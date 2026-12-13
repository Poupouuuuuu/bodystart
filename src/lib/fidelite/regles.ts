/**
 * Carte de fidélité BodyStart (E1, 14/12/2026) : niveau du client et taux de
 * cagnotte sur ses propres achats.
 *
 * Deux règles possibles, choisies par la variable FIDELITE_REGLE :
 *   - « anciennete-2026-10-31 » (par défaut, règle en vigueur, décisions de
 *     l'utilisateur des 30 et 31/10) : 3 % la 1re année de carte, 4 % dès
 *     12 mois, 5 % dès 24 mois ; moins de 200 € d'achats sur les 12 derniers
 *     mois fait redescendre d'un niveau ;
 *   - « paliers-2026-12-01 » (proposition du 01/12, non validée) : Bronze 3 %,
 *     Argent 4 % dès 300 €, Or 5 % dès 600 €, Diamant 5 % dès 1 200 € ; le
 *     niveau monte dès que le seuil est atteint, ne descend jamais en cours
 *     d'année et se revoit chaque 1er janvier sur les achats de l'année écoulée.
 *     Fenêtre du seuil : FIDELITE_FENETRE = « glissante-12-mois » (par défaut)
 *     ou « annee-civile ».
 *
 * Fonctions pures, sans accès réseau ni base. Montants en centimes, taux en
 * points de base (300 = 3 %). Les bornes se comptent en jours de Paris.
 *
 * Choix d'interprétation à faire confirmer (compte rendu E1 du 14/12) :
 *   - le taux d'un achat se calcule sur les achats faits AVANT lui : l'achat
 *     qui franchit un seuil est crédité à l'ancien taux, les suivants au nouveau ;
 *   - « 12 derniers mois » = du lendemain du même jour un an plus tôt jusqu'à
 *     aujourd'hui inclus ;
 *   - règle du 31/10 : le maintien se vérifie en continu (repasser au-dessus
 *     de 200 € sur 12 mois rend le niveau aussitôt) ;
 *   - le taux posé à la main (4 %) est un minimum : il ne baisse jamais un
 *     client qui a mieux ;
 *   - les seuils se mesurent sur la même base que la cagnotte (payé produits
 *     après remises, hors livraison, hors cagnotte, remboursements déduits).
 */
import { ajouterMois, jourDeParis, moisEcoules } from './dates'

export type Achat = {
  /** Instant de la vente. */
  le: Date
  /** Base éligible nette, en centimes, remboursements déduits. */
  montantCents: number
}

export type Niveau = {
  id: string
  nom: string
  tauxBp: number
  avantages: readonly string[]
}

export type NiveauAnciennete = Niveau & { desMois: number }
export type NiveauPalier = Niveau & { seuilCents: number }

export type FenetrePaliers = 'glissante-12-mois' | 'annee-civile'

export type RegleAnciennete = {
  type: 'anciennete'
  id: 'anciennete-2026-10-31'
  libelle: string
  /** Triés par ancienneté croissante, le premier à 0 mois. */
  niveaux: readonly NiveauAnciennete[]
  maintien: { montantCents: number; fenetreMois: number }
}

export type ReglePaliers = {
  type: 'paliers'
  id: 'paliers-2026-12-01'
  libelle: string
  /** Triés par seuil croissant, le premier à 0. */
  niveaux: readonly NiveauPalier[]
  fenetre: FenetrePaliers
}

export type Regle = RegleAnciennete | ReglePaliers
export type IdRegle = Regle['id']

export const REGLE_ANCIENNETE: RegleAnciennete = {
  type: 'anciennete',
  id: 'anciennete-2026-10-31',
  libelle: "Règle du 31/10/2026 : taux selon l'ancienneté de la carte",
  niveaux: [
    { id: 'annee-1', nom: '1re année', tauxBp: 300, desMois: 0, avantages: [] },
    { id: 'annee-2', nom: '2e année', tauxBp: 400, desMois: 12, avantages: [] },
    { id: 'annee-3', nom: 'Dès la 3e année', tauxBp: 500, desMois: 24, avantages: [] },
  ],
  maintien: { montantCents: 20000, fenetreMois: 12 },
}

export const REGLE_PALIERS: ReglePaliers = {
  type: 'paliers',
  id: 'paliers-2026-12-01',
  libelle: "Proposition du 01/12/2026 : paliers selon le montant d'achats",
  niveaux: [
    { id: 'bronze', nom: 'Bronze', tauxBp: 300, seuilCents: 0, avantages: [] },
    { id: 'argent', nom: 'Argent', tauxBp: 400, seuilCents: 30000, avantages: [] },
    { id: 'or', nom: 'Or', tauxBp: 500, seuilCents: 60000, avantages: [] },
    {
      id: 'diamant',
      nom: 'Diamant',
      tauxBp: 500,
      seuilCents: 120000,
      avantages: ['cadeau-annuel', 'acces-anticipe-7-jours'],
    },
  ],
  fenetre: 'glissante-12-mois',
}

/** Règles communes (31/10), reprises telles quelles dans la proposition du 01/12. */
export const CAGNOTTE = {
  /** Utilisation possible dès 1 €. */
  utilisationMinCents: 100,
  /** Jusqu'à 50 % du ticket. */
  plafondTicketRatio: 0.5,
  /** Bonus à la création, utilisable seulement après le premier achat payé. */
  bonusCreationCents: 300,
  /** Parrainage : 5 € une seule fois au parrain et au filleul, au 1er achat payé du filleul. */
  parrainageCents: 500,
  /** Les codes BS- déjà distribués restent valables jusqu'à ce jour inclus (Paris). */
  codesParrainBsJusquAu: '2027-03-31',
} as const

export const REGLE_PAR_DEFAUT: IdRegle = REGLE_ANCIENNETE.id

/** Règle désignée par sa configuration. Une valeur inconnue est une erreur, jamais un repli silencieux. */
export function choisirRegle(id?: string | null, fenetre?: string | null): Regle {
  const choix = (id ?? '').trim() || REGLE_PAR_DEFAUT
  if (choix === REGLE_ANCIENNETE.id) return REGLE_ANCIENNETE
  if (choix === REGLE_PALIERS.id) {
    const f = (fenetre ?? '').trim()
    if (!f) return REGLE_PALIERS
    if (f === 'glissante-12-mois' || f === 'annee-civile') return { ...REGLE_PALIERS, fenetre: f }
    throw new Error(`FIDELITE_FENETRE inconnue : « ${f} »`)
  }
  throw new Error(`FIDELITE_REGLE inconnue : « ${choix} »`)
}

/** Règle active d'après FIDELITE_REGLE et FIDELITE_FENETRE. */
export function regleActive(env: Record<string, string | undefined> = process.env): Regle {
  return choisirRegle(env.FIDELITE_REGLE, env.FIDELITE_FENETRE)
}

export type EntreeNiveau = {
  /** Début de la carte : point de départ de l'ancienneté. */
  carteCreeeLe: Date
  /** Achats identifiés du client, dans n'importe quel ordre. */
  achats: readonly Achat[]
  /** Taux minimum posé à la main (400 = 4 %), ou null. */
  tauxMinimumBp?: number | null
  /** Instant d'évaluation : seuls les achats faits à cet instant ou avant comptent. */
  maintenant: Date
}

export type EtatNiveau = {
  regle: IdRegle
  niveau: Niveau
  /** Taux appliqué aux achats, minimum manuel compris. */
  tauxBp: number
  tauxMinimumApplique: boolean
  /** Achats comptés dans la fenêtre de la règle (12 mois glissants, ou année civile en cours). */
  montantFenetreCents: number
  /** Niveau suivant : montant qui manque (paliers, maintien perdu) ou date à laquelle il arrive (ancienneté). */
  prochain: { niveau: Niveau; manqueCents: number | null; le: string | null } | null
  /** Règle du 31/10 seulement : seuil de maintien sur 12 mois. */
  maintien: { requisCents: number; manqueCents: number; niveauPerdu: boolean } | null
}

type AchatDuJour = { jour: string; cents: number }

/** Achats faits au plus tard à `maintenant`, ramenés au jour de Paris, montants négatifs ignorés. */
function achatsJusqua(achats: readonly Achat[], maintenant: Date): AchatDuJour[] {
  const limite = maintenant.getTime()
  return achats
    .filter((a) => a.le.getTime() <= limite && Number.isFinite(a.montantCents) && a.montantCents > 0)
    .map((a) => ({ jour: jourDeParis(a.le), cents: Math.round(a.montantCents) }))
}

/** Somme des achats faits du lendemain de `apres` jusqu'à `jusqua` inclus. */
function somme(achats: AchatDuJour[], apres: string, jusqua: string): number {
  return achats.reduce((total, a) => (a.jour > apres && a.jour <= jusqua ? total + a.cents : total), 0)
}

function appliquerMinimum(niveau: Niveau, tauxMinimumBp?: number | null) {
  const minimum = tauxMinimumBp != null && Number.isFinite(tauxMinimumBp) ? Math.round(tauxMinimumBp) : 0
  return { tauxBp: Math.max(niveau.tauxBp, minimum), tauxMinimumApplique: minimum > niveau.tauxBp }
}

function niveauAnciennete(regle: RegleAnciennete, entree: EntreeNiveau): EtatNiveau {
  const aujourdhui = jourDeParis(entree.maintenant)
  const debut = jourDeParis(entree.carteCreeeLe)
  const mois = moisEcoules(debut, aujourdhui)
  let index = 0
  regle.niveaux.forEach((n, i) => {
    if (n.desMois <= mois) index = i
  })

  const achats = achatsJusqua(entree.achats, entree.maintenant)
  const montant = somme(achats, ajouterMois(aujourdhui, -regle.maintien.fenetreMois), aujourdhui)
  const manque = Math.max(0, regle.maintien.montantCents - montant)
  const niveauPerdu = index > 0 && manque > 0
  const niveau = regle.niveaux[niveauPerdu ? index - 1 : index]
  const suivant = regle.niveaux[index + 1]

  return {
    regle: regle.id,
    niveau,
    ...appliquerMinimum(niveau, entree.tauxMinimumBp),
    montantFenetreCents: montant,
    prochain: niveauPerdu
      ? { niveau: regle.niveaux[index], manqueCents: manque, le: null }
      : suivant
        ? { niveau: suivant, manqueCents: null, le: ajouterMois(debut, suivant.desMois) }
        : null,
    maintien: { requisCents: regle.maintien.montantCents, manqueCents: manque, niveauPerdu },
  }
}

function niveauPaliers(regle: ReglePaliers, entree: EntreeNiveau): EtatNiveau {
  const aujourdhui = jourDeParis(entree.maintenant)
  const annee = Number(aujourdhui.slice(0, 4))
  const veilleDeLAnnee = `${annee - 1}-12-31`
  const achats = achatsJusqua(entree.achats, entree.maintenant)
  const niveauPour = (cents: number) => {
    let index = 0
    regle.niveaux.forEach((n, i) => {
      if (n.seuilCents <= cents) index = i
    })
    return index
  }

  // Révision du 1er janvier : achats de l'année civile écoulée.
  let index = niveauPour(somme(achats, `${annee - 2}-12-31`, veilleDeLAnnee))
  let montantFenetre: number
  if (regle.fenetre === 'annee-civile') {
    montantFenetre = somme(achats, veilleDeLAnnee, aujourdhui)
    index = Math.max(index, niveauPour(montantFenetre))
  } else {
    // Un seuil franchi à n'importe quel moment de l'année reste acquis jusqu'au 31/12.
    for (const a of achats) {
      if (a.jour > veilleDeLAnnee) index = Math.max(index, niveauPour(somme(achats, ajouterMois(a.jour, -12), a.jour)))
    }
    montantFenetre = somme(achats, ajouterMois(aujourdhui, -12), aujourdhui)
  }

  const niveau = regle.niveaux[index]
  const suivant = regle.niveaux[index + 1]
  return {
    regle: regle.id,
    niveau,
    ...appliquerMinimum(niveau, entree.tauxMinimumBp),
    montantFenetreCents: montantFenetre,
    prochain: suivant
      ? { niveau: suivant, manqueCents: Math.max(0, suivant.seuilCents - montantFenetre), le: null }
      : null,
    maintien: null,
  }
}

/** Niveau et taux du client à l'instant `entree.maintenant`. */
export function niveauDuClient(regle: Regle, entree: EntreeNiveau): EtatNiveau {
  return regle.type === 'anciennete' ? niveauAnciennete(regle, entree) : niveauPaliers(regle, entree)
}

/** Niveau qui s'applique à un achat : calculé sur les achats faits strictement avant lui. */
export function niveauPourUnAchat(regle: Regle, achat: Achat, entree: Omit<EntreeNiveau, 'maintenant'>): EtatNiveau {
  const instant = achat.le.getTime()
  return niveauDuClient(regle, {
    ...entree,
    achats: entree.achats.filter((a) => a.le.getTime() < instant),
    maintenant: achat.le,
  })
}

/** Cagnotte gagnée sur un achat, arrondie au centime inférieur. */
export function gainDeLAchat(montantCents: number, tauxBp: number): number {
  if (!Number.isFinite(montantCents) || montantCents <= 0 || !Number.isFinite(tauxBp) || tauxBp <= 0) return 0
  return Math.floor((Math.round(montantCents) * Math.round(tauxBp)) / 10000)
}
