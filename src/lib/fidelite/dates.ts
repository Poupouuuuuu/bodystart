/**
 * Calendrier de Paris pour la carte de fidélité : toutes les bornes (ancienneté,
 * fenêtres de 12 mois, année civile, expiration) se comptent en jours de Paris,
 * jamais en UTC. Les dates sont des chaînes « AAAA-MM-JJ », comparables telles quelles.
 */

const FORMAT_PARIS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Jour de Paris (AAAA-MM-JJ) d'un instant. */
export function jourDeParis(instant: Date): string {
  return FORMAT_PARIS.format(instant)
}

/** Année civile de Paris d'un instant. */
export function anneeDeParis(instant: Date): number {
  return Number(jourDeParis(instant).slice(0, 4))
}

/**
 * « 2027-01-31 » + 1 mois → « 2027-02-28 » : même quantième, ramené au dernier
 * jour du mois s'il n'existe pas. `mois` peut être négatif.
 */
export function ajouterMois(jour: string, mois: number): string {
  const [a, m, j] = jour.split('-').map(Number)
  const index = a * 12 + (m - 1) + mois
  const annee = Math.floor(index / 12)
  const moisCible = index - annee * 12
  const dernierJour = new Date(Date.UTC(annee, moisCible + 1, 0)).getUTCDate()
  const quantieme = Math.min(j, dernierJour)
  return `${String(annee).padStart(4, '0')}-${String(moisCible + 1).padStart(2, '0')}-${String(quantieme).padStart(2, '0')}`
}

/** Nombre de mois entiers écoulés de `debut` à `fin` (0 si `fin` précède `debut`). */
export function moisEcoules(debut: string, fin: string): number {
  if (fin <= debut) return 0
  const [a1, m1] = debut.split('-').map(Number)
  const [a2, m2] = fin.split('-').map(Number)
  let mois = (a2 - a1) * 12 + (m2 - m1)
  if (ajouterMois(debut, mois) > fin) mois -= 1
  return Math.max(0, mois)
}

/** Veille d'un jour (« 2028-03-01 » → « 2028-02-29 »). */
export function veille(jour: string): string {
  const [a, m, j] = jour.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, j - 1)).toISOString().slice(0, 10)
}
