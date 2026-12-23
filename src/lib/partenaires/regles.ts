// Règles du programme partenaires (Digital, 22/12/2026). Pur. Les mêmes seuils
// sont en base (partenaire_taux, migration 00028) : contrôlé par regles.test.ts.
export const PALIERS = [
  { tauxBp: 500, desCents: 0 },
  { tauxBp: 700, desCents: 60_000 },
  { tauxBp: 1000, desCents: 150_000 },
] as const

/** Remise du client avec le code d'un partenaire. */
export const REMISE_CLIENT = 0.05
/** Sans vente depuis tant de mois : pause. */
export const PAUSE_MOIS = 6

export const GENRES = { coach: 'Coach', club: 'Club', salle: 'Salle', createur: 'Créateur de contenu' } as const
export type Genre = keyof typeof GENRES
export type Statut = 'demande' | 'valide' | 'actif' | 'pause' | 'arrete'

export const tauxPour = (total3MoisCents: number, minimumBp = 0): number =>
  Math.max(minimumBp, PALIERS.findLast((p) => total3MoisCents >= p.desCents)!.tauxBp)

/** Palier suivant qui améliore vraiment le taux, minimum compris. */
export function palierSuivant(total3MoisCents: number, minimumBp = 0): { tauxBp: number; manqueCents: number } | null {
  const actuel = tauxPour(total3MoisCents, minimumBp)
  const p = PALIERS.find((x) => x.tauxBp > actuel)
  return p ? { tauxBp: p.tauxBp, manqueCents: p.desCents - total3MoisCents } : null
}

/**
 * Codes du site et de la boutique : jamais donnés à un partenaire. Le mot seul
 * ou suivi de chiffres (BON5, DIAMANT27), pas un prénom qui commence pareil
 * (BONNIE, AMBRE, LYDIA) : les codes BS-, LY- et AMB- ont un tiret, qu'un code de
 * partenaire n'a jamais.
 */
const RESERVES = /^(?:(?:BON|DIAMANT|ROUE|BIENVENUE|PROCHE|MERCI|CREA|NOEL|BLACK)\d*|BODYSTART.*)$/

export const normaliserCode = (brut: string): string =>
  (brut ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15)

/** Pourquoi ce code ne convient pas, ou null. Un code qui finit par 10 ferait croire à une remise de 10 %. */
export function refusCode(code: string): string | null {
  if (!/^[A-Z0-9]{3,15}$/.test(code)) return '3 à 15 lettres ou chiffres.'
  if (RESERVES.test(code)) return 'Ce code est réservé à la boutique.'
  if (/\D(10|15|20|25|30|50)$/.test(code)) return 'Pas de nombre à la fin : on le lirait comme une remise.'
  return null
}
