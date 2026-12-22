// Tableau comparatif d'une famille de protéines : une ligne par produit et par
// format en stock, valeurs de l'étiquette et prix de la dose. Tout est calculé
// depuis les fiches Shopify, une donnée illisible laisse la case vide, un
// produit épuisé n'a pas de ligne.
//
// Pur. Testé dans comparatif.test.ts.

import { contenance, dosesEntieres, euros, lireTableau, normTexte } from './dose-fiche'
import { nomCarte } from './nom-carte'
import type { SousRayon } from './sous-rayons'
import { valeursComparables } from './valeurs-comparables'
import { variantesVisibles } from './variantes-masquees'

export interface FicheComparable {
  handle: string
  title: string
  format?: { value: string } | null
  valeurs?: { value: string } | null
  variants: {
    nodes: {
      id: string
      availableForSale: boolean
      masque?: { value: string } | null
      price: { amount: string }
      selectedOptions: { name: string; value: string }[]
    }[]
  }
}

export interface LigneComparatif {
  cle: string
  href: string
  nom: string
  /** « 6 kg ». */
  format: string | null
  mention: string | null
  /** « 150 g ». */
  dose: string
  /** « 42 g », « 26 à 27 g ». */
  proteines: string | null
  kcal: string | null
  prix: string
  /** Prix pour 1 000 kcal, si le rayon l'affiche et si la fiche donne les calories. */
  prixEnergie: string | null
  /** Pour trier : le prix pour 1 000 kcal s'il est affiché, sinon celui de la dose. */
  montant: number
}

const OPTION_FORMAT = /^(format|poids|taille|contenance)$/i
const chiffre = (n: number, decimales: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: decimales }).format(n)
const grammes = (n: number) => `${chiffre(n, 1)}\u00a0g`
const libelleFormat = (g: number) => (g >= 1000 ? `${chiffre(g / 1000, 2)}\u00a0kg` : `${chiffre(g, 0)}\u00a0g`)

/** « … : 26 g de protéines et 107 à 110 kcal par dose » : la valeur d'autres parfums, écrite en note. */
function autresProteines(valeurs: string | null | undefined): number[] {
  return (lireTableau(valeurs)?.notes ?? [])
    .map(normTexte)
    .filter((n) => /saveur/.test(n) && !/^pour 100/.test(n))
    .flatMap((n) => [...n.matchAll(/(\d+(?:,\d+)?) g de proteines[^.;]*par (?:dose|portion)/g)])
    .map((m) => parseFloat(m[1].replace(',', '.')))
}

export function lignesComparatif(fiches: FicheComparable[], sr: SousRayon): LigneComparatif[] {
  const lignes: LigneComparatif[] = []
  for (const f of fiches) {
    if (sr.horsTableau?.includes(f.handle)) continue
    const formatMeta = f.format?.value ?? null
    const v = valeursComparables(f.valeurs?.value, formatMeta)
    // Prix de la dose impossible sans son poids ; pour 30 g, il suffit du contenu.
    const dose = sr.base === '30g' ? 30 : v?.dose
    if (!v || !dose) continue
    const par = (cle: 'proteines' | 'kcal') =>
      sr.base === '30g' ? (v.pour100[cle] === null ? null : v.pour100[cle]! * 0.3) : v.parDose[cle]
    const proteines = par('proteines')
    const kcal = par('kcal')
    // Autres parfums : seulement quand la note parle de la même quantité de poudre.
    const autres = proteines !== null && v.dose === dose ? autresProteines(f.valeurs?.value) : []
    const [mini, maxi] = proteines === null ? [0, 0] : [Math.min(proteines, ...autres), Math.max(proteines, ...autres)]

    // Un prix par format en stock, le plus bas de ses parfums.
    const formats = new Map<number, number>()
    for (const x of variantesVisibles(f.variants.nodes)) {
      if (!x.availableForSale) continue
      const option = x.selectedOptions.find((o) => OPTION_FORMAT.test(o.name))?.value ?? null
      const q = contenance(option, formatMeta, f.title)
      if (q?.unite !== 'g') continue
      const prix = parseFloat(x.price.amount)
      formats.set(q.valeur, Math.min(prix, formats.get(q.valeur) ?? Infinity))
    }
    for (const [contenu, prix] of formats) {
      // Dose : doses entières du pot, comme sur la fiche. 30 g : au prorata, la dose des marques diffère.
      const doses = sr.base === '30g' ? contenu / dose : dosesEntieres(contenu, dose)
      if (doses < 1) continue
      const parDose = prix / doses
      const pour1000 = sr.energie && kcal ? (parDose / kcal) * 1000 : null
      lignes.push({
        cle: `${f.handle}-${contenu}`,
        href: `/products/${f.handle}`,
        nom: nomCarte(f.title),
        format: libelleFormat(contenu),
        mention: sr.mentions?.[f.handle] ?? null,
        dose: grammes(dose),
        proteines: proteines === null ? null : mini < maxi ? `${chiffre(mini, 1)} à ${grammes(maxi)}` : grammes(proteines),
        kcal: kcal === null ? null : `${chiffre(kcal, 0)}\u00a0kcal`,
        prix: euros(parDose),
        prixEnergie: pour1000 === null ? null : euros(pour1000),
        // Calories illisibles : en fin de tableau.
        montant: sr.energie ? (pour1000 ?? Infinity) : parDose,
      })
    }
  }
  return lignes.sort((a, b) => a.montant - b.montant)
}

/** Noms courts des produits en stock, pour la description de la page. */
export const nomsEnStock = (produits: { handle: string; title: string; availableForSale?: boolean }[], sr: SousRayon): string[] =>
  produits.filter((p) => p.availableForSale !== false).map((p) => sr.nomsCourts?.[p.handle] ?? nomCarte(p.title))
