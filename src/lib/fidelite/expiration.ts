/**
 * Expiration de la cagnotte (règle du 31/10/2026, inchangée dans la proposition du 01/12) :
 *   - gagnée du 01/01 au 30/11 : utilisable jusqu'au 31/12 de la même année ;
 *   - gagnée en décembre : utilisable jusqu'au 31/12 de l'année suivante ;
 *   - première remise à zéro le 31/12/2027 : rien n'expire avant, y compris
 *     la cagnotte gagnée avant le lancement de la carte ;
 *   - rappel dans le Wallet à partir du 1er décembre de l'année d'expiration.
 * Les jours sont ceux de Paris.
 */
import { jourDeParis } from './dates'

export const PREMIERE_REMISE_A_ZERO = '2027-12-31'

/** Dernier jour (AAAA-MM-JJ, Paris) où un gain fait à `gagneLe` reste utilisable. */
export function dernierJourDuGain(gagneLe: Date): string {
  const jour = jourDeParis(gagneLe)
  const annee = Number(jour.slice(0, 4))
  const mois = Number(jour.slice(5, 7))
  const fin = `${mois === 12 ? annee + 1 : annee}-12-31`
  return fin < PREMIERE_REMISE_A_ZERO ? PREMIERE_REMISE_A_ZERO : fin
}

/**
 * Instant où le gain n'est plus utilisable : le 1er janvier qui suit son dernier
 * jour, à 00 h heure de Paris (toujours UTC+1 en janvier, pas d'heure d'été).
 */
export function finDeValidite(gagneLe: Date): Date {
  const annee = Number(dernierJourDuGain(gagneLe).slice(0, 4))
  return new Date(Date.UTC(annee, 11, 31, 23, 0, 0))
}

/** Premier jour (AAAA-MM-JJ, Paris) du rappel d'expiration dans le Wallet. */
export function debutDuRappel(gagneLe: Date): string {
  return `${dernierJourDuGain(gagneLe).slice(0, 4)}-12-01`
}
