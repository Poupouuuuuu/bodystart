// Règle de la cagnotte, décidée le 22/12/2026 (CGV, article 13). Pur, testé dans
// regles.test.ts. Montants en centimes, taux en points de base (300 = 3 %),
// jours de Paris.
import { jourDeParis } from './dates'

/** Toujours affichés « niveau Argent », jamais « Argent » seul à côté d'un montant. */
export const NIVEAUX = [
  { nom: 'Argent', tauxBp: 300, seuilCents: 0 },
  { nom: 'Or', tauxBp: 400, seuilCents: 30_000 },
  { nom: 'Platine', tauxBp: 500, seuilCents: 60_000 },
  { nom: 'Diamant', tauxBp: 500, seuilCents: 120_000 },
] as const
export type NomNiveau = (typeof NIVEAUX)[number]['nom']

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
  nom: NomNiveau
  tauxBp: number
  /** Achats de l'année civile en cours. */
  anneeCents: number
  /** Niveau suivant et ce qu'il reste à acheter cette année pour l'atteindre. */
  prochain: { nom: NomNiveau; tauxBp: number; manqueCents: number } | null
}

const anneeDeParis = (d: Date) => Number(jourDeParis(d).slice(0, 4))

/** Achats d'une année civile de Paris, passés à cet instant. */
const achatsDe = (achats: readonly Achat[], annee: number, maintenant: Date) =>
  achats.reduce((s, x) => (x.le <= maintenant && x.montantCents > 0 && anneeDeParis(x.le) === annee ? s + Math.round(x.montantCents) : s), 0)

/**
 * Niveau à un instant donné : le meilleur entre les achats de l'année écoulée
 * (révision du 1er janvier) et ceux de l'année en cours. `minimumBp` : taux posé
 * à la main, jamais une baisse.
 */
export function niveau(achats: readonly Achat[], maintenant: Date, minimumBp = 0): EtatNiveau {
  const annee = anneeDeParis(maintenant)
  const rang = (cents: number) => NIVEAUX.findLastIndex((n) => cents >= n.seuilCents)
  const anneeCents = achatsDe(achats, annee, maintenant)
  const i = Math.max(
    rang(anneeCents),
    rang(achatsDe(achats, annee - 1, maintenant)),
    NIVEAUX.findIndex((n) => n.tauxBp >= minimumBp)
  )
  const suivant = NIVEAUX[i + 1]
  return {
    nom: NIVEAUX[i].nom,
    tauxBp: Math.max(NIVEAUX[i].tauxBp, minimumBp),
    anneeCents,
    prochain: suivant ? { nom: suivant.nom, tauxBp: suivant.tauxBp, manqueCents: Math.max(0, suivant.seuilCents - anneeCents) } : null,
  }
}

/** Taux d'un achat : celui d'avant lui. L'achat qui franchit un seuil compte à l'ancien taux. */
export const tauxDeLAchat = (le: Date, achats: readonly Achat[], minimumBp = 0): number =>
  niveau(achats.filter((a) => a.le < le), le, minimumBp).tauxBp

/** Créatine 500 g offerte, une fois par année civile où les achats atteignent le seuil du niveau Diamant. */
export interface CadeauDiamant {
  annee: number
  /** Code commun, réservé dans Shopify aux fiches qui portent l'étiquette, une fois par client. */
  code: string
  etiquette: string
  /** Dernier jour du code : le 31 mars de l'année suivante. */
  jusquAu: string
}

const cadeauDe = (annee: number): CadeauDiamant => ({
  annee,
  code: `DIAMANT${annee % 100}`,
  etiquette: `cagnotte-diamant-${annee % 100}`,
  jusquAu: `${annee + 1}-03-31`,
})

/** Premier cadeau en 2027 : la cagnotte ouvre fin décembre 2026 (Gestion, 22/12/2026). */
export const PREMIERE_ANNEE_DIAMANT = 2027

/** Années dont le cadeau peut encore servir : la précédente jusqu'au 31 mars, puis celle en cours. */
export function anneesDiamant(maintenant: Date): CadeauDiamant[] {
  const jour = jourDeParis(maintenant)
  return [cadeauDe(anneeDeParis(maintenant) - 1), cadeauDe(anneeDeParis(maintenant))].filter((c) => c.annee >= PREMIERE_ANNEE_DIAMANT && jour <= c.jusquAu)
}

/** Atteint avec ces achats ? Un niveau Diamant gardé au 1er janvier ne redonne pas le cadeau. */
export const diamantAtteint = (achats: readonly Achat[], annee: number, maintenant: Date) =>
  achatsDe(achats, annee, maintenant) >= NIVEAUX[NIVEAUX.length - 1].seuilCents

export const cadeauxDiamant = (achats: readonly Achat[], maintenant: Date): CadeauDiamant[] =>
  anneesDiamant(maintenant).filter((c) => diamantAtteint(achats, c.annee, maintenant))
