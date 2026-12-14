/**
 * Moteur de cagnotte de la règle du 31/10 (E1b, 14/12/2026) : appels aux
 * fonctions SQL fidelite_* de la migration 00020, côté serveur uniquement,
 * avec le client service_role.
 *
 * Appelé seulement si FIDELITE_MOTEUR vaut « actif » en production
 * (moteurActif) : webhook orders/paid (commande-payee.ts), webhook des
 * remboursements et annulations (retours-commande.ts), cron quotidien. La
 * caisse passera dessus au lancement, à la place de finalize_order_loyalty.
 *
 * Ce qui ne dépend pas du choix remise ou carte cadeau (point 3.3) est ici :
 * taux de l'achat, gain, bonus, parrainage, utilisation (minimum, plafond),
 * retour, expiration, anonymisation. La base d'une commande Shopify est dans
 * base-commande.ts (elle ne dépend pas de ce choix non plus). La façon
 * d'appliquer la cagnotte au paiement et le non-cumul avec un code en % au
 * paiement viendront avec ce choix.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { chargerCarte } from './carte'
import { CAGNOTTE, niveauPourUnAchat, regleActive, type Regle } from './regles'

export type Canal = 'online' | 'in_store'

export type CodeErreurCagnotte =
  | 'solde_insuffisant'
  | 'sous_le_minimum'
  | 'au_dessus_du_plafond'
  | 'client_anonymise'
  | 'non_cumulable'
  | 'base'

/** Refus du moteur (règle non respectée) ou erreur de base, avec un code stable. */
export class ErreurCagnotte extends Error {
  readonly code: CodeErreurCagnotte

  constructor(code: CodeErreurCagnotte, message: string) {
    super(message)
    this.name = 'ErreurCagnotte'
    this.code = code
  }
}

const CODES_SQL: [string, CodeErreurCagnotte][] = [
  ['insufficient_balance', 'solde_insuffisant'],
  ['below_minimum', 'sous_le_minimum'],
  ['above_cap', 'au_dessus_du_plafond'],
  ['customer_anonymized', 'client_anonymise'],
]

function erreurDeLaBase(fonction: string, message: string): ErreurCagnotte {
  const code = CODES_SQL.find(([sql]) => message.includes(sql))?.[1] ?? 'base'
  return new ErreurCagnotte(code, `[${fonction}] ${message}`)
}

async function appeler<T>(client: SupabaseClient, fonction: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await client.rpc(fonction, args)
  if (error) throw erreurDeLaBase(fonction, error.message)
  return data as T
}

/**
 * Montant de cagnotte utilisable sur un ticket : 0 si un code en % est déjà
 * appliqué (non cumulable), sinon le solde dans la limite de 50 % du ticket,
 * et 0 si cela fait moins de 1 €.
 */
export function montantUtilisableMax(disponibleCents: number, ticketCents: number, options: { codePourcentage?: boolean } = {}): number {
  if (options.codePourcentage) return 0
  if (!Number.isFinite(disponibleCents) || !Number.isFinite(ticketCents)) return 0
  const max = Math.min(Math.floor(disponibleCents), Math.floor(ticketCents * CAGNOTTE.plafondTicketRatio))
  return max >= CAGNOTTE.utilisationMinCents ? max : 0
}

export type EntreeAchat = {
  customerId: string
  /** Référence unique de la commande (id Shopify, ou « caisse-… »). */
  orderRef: string
  canal: Canal
  /** Base de la cagnotte (projet de CGV 12.2), en centimes. */
  baseCents: number
  /** Instant de la vente. */
  le: Date
  /** Code de parrainage saisi au 1er achat, s'il y en a un. */
  codeParrain?: string | null
  /**
   * Codes de réduction appliqués à la commande. Si le code du parrain y
   * figure, le filleul a eu la remise de l'ancien code BS- (10 € dès 60 €,
   * jusqu'au 31/03/2027) et ne touche pas les 5 € de parrainage (00021).
   */
  codesRemise?: Array<string | null | undefined> | null
  staffUserId?: string | null
}

export type ResultatAchat =
  | { credite: false; raison: 'sans_carte' | 'carte_bloquee' | 'deja_traite'; tauxBp: number | null }
  | {
      credite: true
      tauxBp: number
      gainCents: number
      finDeValidite: string
      premierAchat: boolean
      bonusDebloqueCents: number
      /** Parrainage versé à l'acheteur (0 s'il a eu la remise BS-). */
      parrainageFilleulCents: number
      /** Parrainage versé à son parrain. */
      parrainageParrainCents: number
      remiseBsEue: boolean
      parrainId: string | null
      soldeCents: number
      detteCents: number
    }

type RetourAchatSql = {
  idempotent_skip: boolean
  earned_cents?: number
  expires_at?: string
  is_first_purchase?: boolean
  welcome_bonus_unlocked_cents?: number
  referral_bonus_cents?: number
  referee_bonus_cents?: number
  referee_had_bs_discount?: boolean
  referrer_id?: string | null
  balance_cents?: number
  debt_cents?: number
}

/** Codes de réduction sans vides ni doublons ; null si non transmis. */
function codesNettoyes(codes: EntreeAchat['codesRemise']): string[] | null {
  if (!codes) return null
  return [...new Set(codes.map((c) => (typeof c === 'string' ? c.trim().toUpperCase() : '')).filter((c) => c.length > 0))]
}

/**
 * Crédite la cagnotte d'un achat payé. Le taux est celui du client avant cet
 * achat (règle active), minimum manuel compris. Sans carte, ou carte bloquée,
 * rien n'est crédité.
 */
export async function crediterAchat(client: SupabaseClient, entree: EntreeAchat, regle: Regle = regleActive()): Promise<ResultatAchat> {
  const donnees = await chargerCarte(client, entree.customerId, entree.le)
  if (!donnees) return { credite: false, raison: 'sans_carte', tauxBp: null }
  if (donnees.carte.statut !== 'active') return { credite: false, raison: 'carte_bloquee', tauxBp: null }

  const { tauxBp } = niveauPourUnAchat(
    regle,
    { le: entree.le, montantCents: entree.baseCents },
    { carteCreeeLe: donnees.carte.debutLe, achats: donnees.achats, tauxMinimumBp: donnees.carte.tauxMinimumBp }
  )

  const r = await appeler<RetourAchatSql>(client, 'fidelite_crediter_achat', {
    p_customer_id: entree.customerId,
    p_order_ref: entree.orderRef,
    p_channel: entree.canal,
    p_eligible_cents: Math.max(0, Math.round(entree.baseCents)),
    p_rate_bp: tauxBp,
    p_purchased_at: entree.le.toISOString(),
    p_referred_by_code_used: entree.codeParrain?.trim().toUpperCase() || null,
    p_staff_user_id: entree.staffUserId ?? null,
    p_referral_bonus_cents: CAGNOTTE.parrainageCents,
    p_discount_codes: codesNettoyes(entree.codesRemise),
  })
  if (r.idempotent_skip) return { credite: false, raison: 'deja_traite', tauxBp }

  return {
    credite: true,
    tauxBp,
    gainCents: r.earned_cents ?? 0,
    finDeValidite: r.expires_at ?? '',
    premierAchat: r.is_first_purchase ?? false,
    bonusDebloqueCents: r.welcome_bonus_unlocked_cents ?? 0,
    parrainageFilleulCents: r.referee_bonus_cents ?? 0,
    parrainageParrainCents: r.referral_bonus_cents ?? 0,
    remiseBsEue: r.referee_had_bs_discount ?? false,
    parrainId: r.referrer_id ?? null,
    soldeCents: r.balance_cents ?? 0,
    detteCents: r.debt_cents ?? 0,
  }
}

export type EntreeUtilisation = {
  customerId: string
  orderRef: string
  montantCents: number
  canal: Canal
  /** Ticket de référence pour le plafond de 50 %. */
  ticketCents: number
  /** Un code en % est appliqué : la cagnotte n'est pas cumulable. */
  codePourcentage?: boolean
  staffUserId?: string | null
}

/** Utilise la cagnotte sur une commande. Refus : ErreurCagnotte avec le code de la règle. */
export async function utiliserCagnotte(
  client: SupabaseClient,
  entree: EntreeUtilisation
): Promise<{ dejaTraite: boolean; soldeCents: number | null }> {
  if (entree.codePourcentage) {
    throw new ErreurCagnotte('non_cumulable', '[utiliserCagnotte] non cumulable avec un code en %')
  }
  const r = await appeler<{ idempotent_skip: boolean; balance_cents?: number }>(client, 'fidelite_utiliser', {
    p_customer_id: entree.customerId,
    p_order_ref: entree.orderRef,
    p_amount_cents: Math.round(entree.montantCents),
    p_channel: entree.canal,
    p_ticket_cents: Math.round(entree.ticketCents),
    p_staff_user_id: entree.staffUserId ?? null,
    p_min_cents: CAGNOTTE.utilisationMinCents,
    p_cap_ratio: CAGNOTTE.plafondTicketRatio,
  })
  return { dejaTraite: r.idempotent_skip, soldeCents: r.balance_cents ?? null }
}

export type EntreeRetour = {
  /** Référence unique du remboursement (id Shopify du refund, ou « caisse-… »). */
  refundRef: string
  orderRef: string
  /** Part de la base de la cagnotte remboursée par ce remboursement. */
  baseRembourseeCents: number
  /** Cagnotte utilisée à recréditer, si on la connaît ; sinon prorata de la base. */
  cagnotteARecrediterCents?: number | null
}

export type ResultatRetour =
  | { traite: false; raison: 'deja_traite' | 'commande_inconnue' }
  | { traite: true; gainRetireCents: number; detteAjouteeCents: number; cagnotteRecrediteeCents: number; soldeCents: number; detteCents: number }

type RetourSql = {
  idempotent_skip: boolean
  reason?: string
  earn_reversed_cents?: number
  debt_added_cents?: number
  spend_recredited_cents?: number
  balance_cents?: number
  debt_cents?: number
}

/** Retour : retire la cagnotte gagnée (dette si déjà utilisée) et recrédite la cagnotte utilisée. */
export async function retourAchat(client: SupabaseClient, entree: EntreeRetour): Promise<ResultatRetour> {
  const r = await appeler<RetourSql>(client, 'fidelite_retour', {
    p_refund_ref: entree.refundRef,
    p_order_ref: entree.orderRef,
    p_refunded_eligible_cents: Math.max(0, Math.round(entree.baseRembourseeCents)),
    p_spend_recredit_cents: entree.cagnotteARecrediterCents == null ? null : Math.max(0, Math.round(entree.cagnotteARecrediterCents)),
  })
  return resultatRetour(r)
}

export type EntreeRetourCumule = {
  /** Référence unique du remboursement (id Shopify du refund, ou « annulation-<commande> »). */
  refundRef: string
  orderRef: string
  /**
   * Produits remboursés depuis le début de la commande, ce remboursement
   * compris (après remises, hors cartes cadeaux).
   */
  produitsRembourseCumulCents: number
  /** Produits de la commande (même lecture). */
  produitsCommandeCents: number
}

/**
 * Retour par part cumulée (migration 00023) : la base calcule elle-même,
 * sous le verrou du client, ce qui reste à retirer et à recréditer. Rejoué,
 * en double ou dans le désordre, un remboursement ne retire jamais plus que
 * la part cumulée.
 */
export async function retourCumule(client: SupabaseClient, entree: EntreeRetourCumule): Promise<ResultatRetour> {
  const r = await appeler<RetourSql>(client, 'fidelite_retour_cumul', {
    p_refund_ref: entree.refundRef,
    p_order_ref: entree.orderRef,
    p_refunded_products_cents: Math.max(0, Math.round(entree.produitsRembourseCumulCents)),
    p_order_products_cents: Math.max(0, Math.round(entree.produitsCommandeCents)),
  })
  return resultatRetour(r)
}

function resultatRetour(r: RetourSql): ResultatRetour {
  if (r.idempotent_skip) return { traite: false, raison: 'deja_traite' }
  if (r.reason === 'unknown_order') return { traite: false, raison: 'commande_inconnue' }
  return {
    traite: true,
    gainRetireCents: r.earn_reversed_cents ?? 0,
    detteAjouteeCents: r.debt_added_cents ?? 0,
    cagnotteRecrediteeCents: r.spend_recredited_cents ?? 0,
    soldeCents: r.balance_cents ?? 0,
    detteCents: r.debt_cents ?? 0,
  }
}

/**
 * Crée la carte d'un client (idempotent) avec le bonus de bienvenue, bloqué
 * jusqu'au 1er achat payé. `debutLe` : début de l'ancienneté (reprise des
 * membres actuels) ; `bonusCents` : 0 pour ne pas en donner.
 */
export async function creerCarte(
  client: SupabaseClient,
  entree: { customerId: string; bonusCents?: number; debutLe?: Date | null }
): Promise<{ creee: boolean; numero: string }> {
  const r = await appeler<{ created: boolean; card_number: string }>(client, 'fidelite_creer_carte', {
    p_customer_id: entree.customerId,
    p_bonus_cents: entree.bonusCents ?? CAGNOTTE.bonusCreationCents,
    p_started_at: entree.debutLe ? entree.debutLe.toISOString() : null,
  })
  return { creee: r.created, numero: r.card_number }
}

/** Met à zéro les lots arrivés à échéance (cron quotidien). */
export async function expirerCagnottes(client: SupabaseClient): Promise<{ clients: number; expireCents: number }> {
  const r = await appeler<{ customers: number; expired_cents: number }>(client, 'fidelite_expirer', {})
  return { clients: r.customers, expireCents: r.expired_cents }
}

/** Durée de conservation annoncée dans le texte de confidentialité : 3 ans après le dernier achat. */
export const CONSERVATION_ANNEES = 3

/** Anonymise les membres sans achat depuis CONSERVATION_ANNEES ans (cron quotidien, par lots). */
export async function anonymiserInactifs(client: SupabaseClient, limite = 500): Promise<{ clients: number }> {
  const r = await appeler<{ customers: number }>(client, 'fidelite_anonymiser', {
    p_years: CONSERVATION_ANNEES,
    p_limit: limite,
  })
  return { clients: r.customers }
}

/**
 * Le moteur ne tourne qu'en production, et seulement une fois activé
 * (FIDELITE_MOTEUR=actif, au lancement). Jamais depuis un aperçu Vercel.
 */
export function moteurActif(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV === 'production' && env.FIDELITE_MOTEUR === 'actif'
}
