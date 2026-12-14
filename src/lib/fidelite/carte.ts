/**
 * « Carte d'un client » (E1, 14/12/2026) : lit la carte, le solde et les achats
 * identifiés dans Supabase, puis calcule le niveau avec la règle active
 * (src/lib/fidelite/regles.ts).
 *
 * Côté serveur uniquement, avec le client service_role. Aucune route ne
 * l'expose encore : la carte Wallet (E2) et l'extension de caisse (E3) s'en
 * serviront.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { anneeDeParis } from './dates'
import { niveauDuClient, regleActive, type Achat, type EtatNiveau, type Regle } from './regles'

export type DonneesCarte = {
  carte: { numero: string; statut: 'active' | 'blocked'; debutLe: Date; tauxMinimumBp: number | null }
  /** Cagnotte disponible (lots débloqués, non expirés), jamais négative. */
  disponibleCents: number
  /** Dette après un retour (migration 00020), jamais négative. */
  detteCents: number
  achats: Achat[]
}

export type EtatCarte = {
  numero: string
  active: boolean
  /** Solde affiché : disponible moins dette (négatif tant qu'une dette court). */
  soldeCents: number
  disponibleCents: number
  detteCents: number
  niveau: EtatNiveau
}

/** Assemble l'état de la carte à partir des données déjà lues. */
export function etatDeLaCarte(donnees: DonneesCarte, regle: Regle, maintenant: Date): EtatCarte {
  return {
    numero: donnees.carte.numero,
    active: donnees.carte.statut === 'active',
    soldeCents: donnees.disponibleCents - donnees.detteCents,
    disponibleCents: donnees.disponibleCents,
    detteCents: donnees.detteCents,
    niveau: niveauDuClient(regle, {
      carteCreeeLe: donnees.carte.debutLe,
      achats: donnees.achats,
      tauxMinimumBp: donnees.carte.tauxMinimumBp,
      maintenant,
    }),
  }
}

/**
 * Plus ancien instant dont les achats peuvent compter : le 1er janvier d'il y
 * a deux ans à 00 h, heure de Paris. Couvre l'année de carte écoulée (contrôle
 * à la date anniversaire, jusqu'à 24 mois en arrière), les 12 derniers mois,
 * l'année civile écoulée (révision des paliers) et les fenêtres glissantes des
 * achats de l'année en cours.
 */
export function debutDeLHistorique(maintenant: Date): Date {
  const anneeDeDebut = anneeDeParis(maintenant) - 2
  return new Date(Date.UTC(anneeDeDebut - 1, 11, 31, 23, 0, 0))
}

type LigneCarte = { card_number: string; status: 'active' | 'blocked'; started_at: string; min_rate_bp: number | null }
type LigneClient = { loyalty_balance_cents: number; loyalty_debt_cents: number | null }
type LigneAchat = { eligible_cents: number; refunded_cents: number; purchased_at: string }

/** Lit la carte, le solde et les achats utiles. null si le client n'a pas de carte. */
export async function chargerCarte(client: SupabaseClient, customerId: string, maintenant: Date): Promise<DonneesCarte | null> {
  const [carte, fiche, achats] = await Promise.all([
    client
      .from('loyalty_cards')
      .select('card_number, status, started_at, min_rate_bp')
      .eq('customer_id', customerId)
      .maybeSingle<LigneCarte>(),
    client
      .from('loyalty_customers')
      .select('loyalty_balance_cents, loyalty_debt_cents')
      .eq('id', customerId)
      .maybeSingle<LigneClient>(),
    client
      .from('loyalty_purchases')
      .select('eligible_cents, refunded_cents, purchased_at')
      .eq('customer_id', customerId)
      .gte('purchased_at', debutDeLHistorique(maintenant).toISOString())
      .lte('purchased_at', maintenant.toISOString())
      .returns<LigneAchat[]>(),
  ])
  for (const r of [carte, fiche, achats]) {
    if (r.error) throw new Error(`[chargerCarte] ${r.error.message}`)
  }
  if (!carte.data || !fiche.data) return null

  return {
    carte: {
      numero: carte.data.card_number,
      statut: carte.data.status,
      debutLe: new Date(carte.data.started_at),
      tauxMinimumBp: carte.data.min_rate_bp,
    },
    disponibleCents: fiche.data.loyalty_balance_cents,
    detteCents: fiche.data.loyalty_debt_cents ?? 0,
    achats: (achats.data ?? []).map((a) => ({
      le: new Date(a.purchased_at),
      montantCents: a.eligible_cents - a.refunded_cents,
    })),
  }
}

/** État de la carte d'un client avec la règle active, ou null s'il n'a pas de carte. */
export async function carteDuClient(
  client: SupabaseClient,
  customerId: string,
  maintenant: Date = new Date(),
  regle: Regle = regleActive()
): Promise<EtatCarte | null> {
  const donnees = await chargerCarte(client, customerId, maintenant)
  return donnees ? etatDeLaCarte(donnees, regle, maintenant) : null
}
