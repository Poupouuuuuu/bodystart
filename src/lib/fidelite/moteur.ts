/**
 * Moteur de la cagnotte : appels aux fonctions SQL fidelite_* (migrations 00020
 * à 00025), côté serveur, avec le client service_role. Ne tourne que si
 * moteurActif() : cagnotte ouverte et production, jamais depuis un aperçu.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { chargerFiche } from './carte'
import { CAGNOTTE_OUVERTE } from './ouverture'
import { CAGNOTTE, tauxDeLAchat } from './regles'

export type Canal = 'online' | 'in_store'

export type CodeErreurCagnotte =
  | 'client_anonymise'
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

export type EntreeAchat = {
  customerId: string
  /** Référence unique de la commande (id Shopify). */
  orderRef: string
  canal: Canal
  /** Payé pour les produits, après remises et bon. */
  baseCents: number
  le: Date
  codeParrain?: string | null
  /** Codes de réduction de la commande : le filleul qui a eu les 10 € de l'ancien code BS- ne touche pas les 5 €. */
  codesRemise?: string[]
  /** Commande payée avant l'activation : 3 € de bienvenue, jamais les 5 € du parrainage (CGV 13.4). */
  sansParrainage?: boolean
}

export type ResultatAchat =
  | { credite: false; raison: 'sans_carte' | 'carte_bloquee' | 'deja_traite' }
  | { credite: true; tauxBp: number; gainCents: number; bonusCents: number; parrainageCents: number; commissionCents: number; parrainId: string | null; soldeCents: number }

/** Crédite un achat payé, au taux d'avant cet achat. Sans fiche, ou fiche bloquée : rien. */
export async function crediterAchat(client: SupabaseClient, e: EntreeAchat): Promise<ResultatAchat> {
  const fiche = await chargerFiche(client, e.customerId, e.le)
  if (!fiche) return { credite: false, raison: 'sans_carte' }
  if (!fiche.active) return { credite: false, raison: 'carte_bloquee' }
  const tauxBp = tauxDeLAchat(e.le, fiche.achats, fiche.tauxMinimumBp)
  const r = await appeler<{
    idempotent_skip: boolean
    earned_cents: number
    welcome_bonus_unlocked_cents: number
    referee_bonus_cents: number
    commission_cents: number
    referrer_id: string | null
    balance_cents: number
  }>(client, 'fidelite_crediter_achat', {
    p_customer_id: e.customerId,
    p_order_ref: e.orderRef,
    p_channel: e.canal,
    p_eligible_cents: Math.max(0, Math.round(e.baseCents)),
    p_rate_bp: tauxBp,
    p_purchased_at: e.le.toISOString(),
    p_referred_by_code_used: e.sansParrainage ? null : e.codeParrain?.trim().toUpperCase() || null,
    p_referral_bonus_cents: e.sansParrainage ? 0 : CAGNOTTE.parrainageCents,
    p_discount_codes: (e.codesRemise ?? []).map((c) => c.trim().toUpperCase()).filter(Boolean),
    p_welcome_cents: CAGNOTTE.bienvenueCents,
    p_referral_min_cents: CAGNOTTE.parrainageDesCents,
    p_commission_bp: CAGNOTTE.commissionBp,
  })
  if (r.idempotent_skip) return { credite: false, raison: 'deja_traite' }
  return {
    credite: true,
    tauxBp,
    gainCents: r.earned_cents,
    bonusCents: r.welcome_bonus_unlocked_cents,
    parrainageCents: r.referee_bonus_cents,
    commissionCents: r.commission_cents,
    parrainId: r.referrer_id,
    soldeCents: r.balance_cents,
  }
}

/** Débite un bon déjà déduit par Shopify. Jamais refusé : le manque devient une dette. */
export const utiliserBon = (client: SupabaseClient, e: { customerId: string; orderRef: string; cents: number; canal: Canal }) =>
  appeler<{ idempotent_skip: boolean; debt_added_cents?: number }>(client, 'fidelite_utiliser_bon', {
    p_customer_id: e.customerId,
    p_order_ref: e.orderRef,
    p_amount_cents: e.cents,
    p_channel: e.canal,
  })

/** Au premier passage après l'ouverture : reprend les membres et les soldes actuels. Ensuite, ne fait rien. */
export const ouvrir = (client: SupabaseClient) => appeler<{ deja_ouverte: boolean }>(client, 'fidelite_ouvrir', {})

/** Fiche d'un nouveau membre et preuve de son accord : date, lieu, et vente si c'est en caisse. Sans effet s'il l'a déjà. */
export async function adherer(client: SupabaseClient, customerId: string, canal: 'site' | 'boutique', vente?: { le: Date; ref: string }): Promise<void> {
  await appeler(client, 'fidelite_creer_carte', { p_customer_id: customerId, p_bonus_cents: 0 })
  const { error } = await client
    .from('loyalty_customers')
    .update({ accord_le: (vente?.le ?? new Date()).toISOString(), accord_canal: canal, accord_ref: vente?.ref ?? null })
    .eq('id', customerId)
    .is('accord_le', null)
  if (error) throw new ErreurCagnotte('base', `[adherer] ${error.message}`)
}

type RetourSql = {
  idempotent_skip: boolean
  reason?: string
  earn_reversed_cents?: number
  debt_added_cents?: number
  spend_recredited_cents?: number
  balance_cents?: number
  debt_cents?: number
}

export type ResultatRetour =
  | { traite: false; raison: 'deja_traite' | 'commande_inconnue' }
  | { traite: true; gainRetireCents: number; detteAjouteeCents: number; cagnotteRecrediteeCents: number; soldeCents: number; detteCents: number }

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

export const moteurActif = (): boolean => CAGNOTTE_OUVERTE && process.env.VERCEL_ENV === 'production'

/** Départ demandé par le client : efface ses données et son solde, tout de suite. */
export const quitter = (client: SupabaseClient, customerId: string) =>
  appeler<{ deja_parti: boolean; perdu_cents: number }>(client, 'fidelite_quitter', { p_customer_id: customerId })

/** Relevé sans donnée personnelle (équipe, Finances). `garder` : l'enregistre à la date du jour de Paris. */
export const releve = (client: SupabaseClient, garder = false) =>
  appeler<Record<string, unknown>>(client, garder ? 'fidelite_enregistrer_releve' : 'fidelite_releve', {})

/** Fiches dont les étiquettes de bons ne correspondent plus au solde. */
export const bonsEnRetard = async (client: SupabaseClient): Promise<string[]> =>
  ((await appeler<{ id: string }[] | null>(client, 'fidelite_bons_en_retard', {})) ?? []).map((l) => l.id)
