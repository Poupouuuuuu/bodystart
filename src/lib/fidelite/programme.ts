// Ce que l'espace client montre du programme. Côté serveur.
import type { SupabaseClient } from '@supabase/supabase-js'
import { chargerFiche, niveauDeLaFiche } from './carte'
import { jourDeParis } from './dates'
import { bonsPour, cadeauxDiamant, PREMIERE_ANNEE_DIAMANT, type EtatNiveau } from './regles'

export interface Programme extends EtatNiveau {
  /** Utilisable, dette déduite. */
  soldeCents: number
  detteCents: number
  /** Codes des bons que ce solde permet. */
  bons: string[]
  /** Créatine du niveau Diamant : code et dernier jour. Le site ne sait pas s'il a déjà servi, Shopify si. */
  cadeaux: { code: string; jusquAu: string }[]
  /** Les achats de cette année peuvent donner la créatine. */
  cadeauCetteAnnee: boolean
  /** Prochaine part qui expire ; l'ancien solde, sans fin de validité, n'en fait pas partie. */
  expire: { cents: number; le: string } | null
}

export async function lireProgramme(client: SupabaseClient, customerId: string, maintenant = new Date()): Promise<Programme | null> {
  const [fiche, lots] = await Promise.all([
    chargerFiche(client, customerId, maintenant),
    client
      .from('loyalty_lots')
      .select('remaining_cents, expires_at')
      .eq('customer_id', customerId)
      .gt('remaining_cents', 0)
      .gt('expires_at', maintenant.toISOString())
      .lt('expires_at', '2200-01-01')
      .order('expires_at'),
  ])
  if (lots.error) throw new Error(`[programme] ${lots.error.message}`)
  if (!fiche) return null
  const l = (lots.data ?? []) as { remaining_cents: number; expires_at: string }[]
  const le = l[0]?.expires_at
  return {
    ...niveauDeLaFiche(fiche, maintenant),
    soldeCents: fiche.soldeCents,
    detteCents: fiche.detteCents,
    bons: bonsPour(fiche.soldeCents).map((b) => b.code),
    cadeaux: cadeauxDiamant(fiche.achats, maintenant).map(({ code, jusquAu }) => ({ code, jusquAu })),
    cadeauCetteAnnee: Number(jourDeParis(maintenant).slice(0, 4)) >= PREMIERE_ANNEE_DIAMANT,
    // Dernier jour utile : la veille de la fin (1er janvier à 0 h).
    expire: le
      ? { cents: l.filter((x) => x.expires_at === le).reduce((s, x) => s + x.remaining_cents, 0), le: new Date(Date.parse(le) - 1000).toISOString() }
      : null,
  }
}
