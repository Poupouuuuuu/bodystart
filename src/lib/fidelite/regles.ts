// Règle de la cagnotte, décidée le 22/12/2026 (CGV, article 13). Pur, testé dans
// regles.test.ts. Montants en centimes, taux en points de base (300 = 3 %),
// jours de Paris.
import { jourDeParis } from './dates'

export const NIVEAUX = [
  { tauxBp: 300, seuilCents: 0 },
  { tauxBp: 400, seuilCents: 30_000 },
  { tauxBp: 500, seuilCents: 60_000 },
] as const

export const CAGNOTTE = {
  /** 1er achat payé avec le numéro, une seule fois. */
  bienvenueCents: 300,
  /** Au parrain et au filleul, au 1er achat du filleul, à la place des 3 €. */
  parrainageCents: 500,
  parrainageDesCents: 6_000,
  /** Filleuls rattachés avant l'ouverture : 5 % à leur parrain, à vie. */
  commissionBp: 500,
} as const

/** Bons communs, un seul par achat. Codes et étiquettes à garder égaux à ceux créés dans Shopify. */
export const BONS = [
  { code: 'BON5', cents: 500, desCents: 1_000, etiquette: 'cagnotte-5' },
  { code: 'BON10', cents: 1_000, desCents: 2_000, etiquette: 'cagnotte-10' },
  { code: 'BON20', cents: 2_000, desCents: 4_000, etiquette: 'cagnotte-20' },
] as const
export type Bon = (typeof BONS)[number]

export const bonDuCode = (code: string | null | undefined): Bon | undefined =>
  BONS.find((b) => b.code === (code ?? '').trim().toUpperCase())

/** Bons que ce solde (dette déduite) permet. */
export const bonsPour = (soldeCents: number): Bon[] => BONS.filter((b) => soldeCents >= b.cents)

export interface Achat {
  le: Date
  /** Payé pour les produits, remises, bon et remboursements déduits. */
  montantCents: number
}

export interface EtatNiveau {
  tauxBp: number
  /** Achats de l'année civile en cours. */
  anneeCents: number
  /** Niveau suivant et ce qu'il reste à acheter cette année pour l'atteindre. */
  prochain: { tauxBp: number; manqueCents: number } | null
}

/**
 * Niveau à un instant donné : le meilleur entre les achats de l'année écoulée
 * (révision du 1er janvier) et ceux de l'année en cours. `minimumBp` : taux posé
 * à la main, jamais une baisse.
 */
export function niveau(achats: readonly Achat[], maintenant: Date, minimumBp = 0): EtatNiveau {
  const annee = Number(jourDeParis(maintenant).slice(0, 4))
  const total = (a: number) =>
    achats.reduce((s, x) => (x.le <= maintenant && x.montantCents > 0 && Number(jourDeParis(x.le).slice(0, 4)) === a ? s + Math.round(x.montantCents) : s), 0)
  const rang = (cents: number) => NIVEAUX.findLastIndex((n) => cents >= n.seuilCents)
  const anneeCents = total(annee)
  const i = Math.max(rang(anneeCents), rang(total(annee - 1)))
  const suivant = NIVEAUX[i + 1]
  return {
    tauxBp: Math.max(NIVEAUX[i].tauxBp, minimumBp),
    anneeCents,
    prochain: suivant ? { tauxBp: suivant.tauxBp, manqueCents: Math.max(0, suivant.seuilCents - anneeCents) } : null,
  }
}

/** Taux d'un achat : celui d'avant lui. L'achat qui franchit un seuil compte à l'ancien taux. */
export const tauxDeLAchat = (le: Date, achats: readonly Achat[], minimumBp = 0): number =>
  niveau(achats.filter((a) => a.le < le), le, minimumBp).tauxBp
