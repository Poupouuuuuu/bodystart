// Relevé de la cagnotte : forme rendue par fidelite_releve() et export tableur.
export interface Releve {
  le: string
  comptes: number
  comptes_avec_solde: number
  solde_cents: number
  dette_cents: number
  expire_cents: number
  gains: { mois: string; origine: string; gagne_cents: number; restant_cents: number }[]
  bons: { mois: string; bon_cents: number; canal: string; nombre: number; montant_cents: number }[]
}

export const ORIGINES: Record<string, string> = {
  fidelite: 'Fidélité',
  bonus: 'Bonus de 1er achat',
  parrainage: 'Parrainage',
  partenaire: 'Partenaire',
  ancien_solde: 'Ancien solde',
  bon_rendu: 'Bon rendu',
  correction: 'Correction',
}

/**
 * Relevé à l'écran : un bon rendu (commande remboursée, essais compris) ne
 * compte plus, un gain repris en entier n'a plus de ligne. Affichage seulement :
 * l'export garde tout, et aucun total en euros ne change.
 */
export function relevePourEcran(r: Releve) {
  return {
    gains: r.gains.filter((g) => g.gagne_cents !== 0 || g.restant_cents !== 0),
    // Chaque ligne regroupe des bons de même montant : ce qui reste, divisé par ce montant.
    bonsUtilises: r.bons.reduce((n, b) => n + (b.bon_cents > 0 ? Math.ceil(b.montant_cents / b.bon_cents) : 0), 0),
    bonsCents: r.bons.reduce((c, b) => c + b.montant_cents, 0),
  }
}

const euros = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')

/** Point-virgule, virgule décimale et marque d'encodage : s'ouvre tel quel dans Excel en français. */
export function csvDuReleve(r: Releve): string {
  const lignes: (string | number)[][] = [
    ['Relevé du', r.le.slice(0, 10)],
    ['Comptes', r.comptes],
    ['Comptes avec un solde', r.comptes_avec_solde],
    ['Total des soldes (€)', euros(r.solde_cents)],
    ['Total des dettes (€)', euros(r.dette_cents)],
    ['Total expiré (€)', euros(r.expire_cents)],
    [],
    ['Mois du gain', 'Origine', 'Gagné (€)', 'Restant (€)'],
    ...r.gains.map((g) => [g.mois, ORIGINES[g.origine] ?? g.origine, euros(g.gagne_cents), euros(g.restant_cents)]),
    [],
    ['Mois du bon', 'Bon (€)', 'Canal', 'Nombre', 'Montant utilisé (€)'],
    ...r.bons.map((b) => [b.mois, euros(b.bon_cents), b.canal === 'in_store' ? 'Boutique' : 'Site', b.nombre, euros(b.montant_cents)]),
  ]
  return `\uFEFF${lignes.map((l) => l.join(';')).join('\r\n')}\r\n`
}
