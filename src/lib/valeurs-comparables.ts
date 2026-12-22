// Valeurs nutritionnelles d'une fiche, ramenées à la même base pour comparer des
// produits (pages gainers, clear whey et whey isolate).
//
// Tout vient du métachamp custom.valeurs_nutritionnelles, écrit de plusieurs
// façons selon la marque : une colonne par dose, une colonne pour 100 g, les deux,
// ou les deux dans la même case (« 85 g (100 g) · 20 g (dose) »). Une valeur
// illisible reste à null et la case du tableau est vide : rien n'est estimé.
//
// Pur, sans réseau. Testé dans valeurs-comparables.test.ts sur les vrais tableaux.

import { doseDeFiche, doseDeTitre, lireTableau, nombre, normTexte, POUR_100 } from './dose-fiche'

/** Grammes, ou kcal pour l'énergie. */
export interface Macros {
  proteines: number | null
  glucides: number | null
  sucres: number | null
  lipides: number | null
  kcal: number | null
}

export interface ValeursComparables {
  /** Poids d'une dose, en grammes. */
  dose: number | null
  parDose: Macros
  pour100: Macros
}

type Cle = keyof Macros
const CLES: Cle[] = ['proteines', 'glucides', 'sucres', 'lipides', 'kcal']
const LIGNES: Record<Cle, RegExp> = {
  proteines: /^proteines?$/,
  glucides: /^glucides$/,
  sucres: /^(dont )?sucres$/,
  lipides: /^(lipides|matieres grasses)$/,
  kcal: /^(energie|calories)\b/,
}
const vide = (): Macros => ({ proteines: null, glucides: null, sucres: null, lipides: null, kcal: null })

const N = String.raw`(\d{1,3}(?:[  \s]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)`
const GRAMMES = new RegExp(`^${N}\\s*g(?![a-z])`)
const SUCRES = new RegExp(`dont sucres\\s*:?\\s*${N}\\s*g`)
const KCAL = new RegExp(`${N}\\s*kcal`)

/** « < 0,5 g » : la valeur exacte n'est pas sur l'étiquette, la case reste vide. */
function valeur(cellule: string, cle: Cle): number | null {
  const t = normTexte(cellule)
  if (cle === 'kcal') {
    const m = KCAL.exec(t)
    return m ? nombre(m[1]) : null
  }
  const m = GRAMMES.exec(t)
  return m ? nombre(m[1]) : null
}

/** « 85 g (100 g) · 20 g (dose) » → une valeur par base. */
function deuxBases(cellule: string): { cent: string; dose: string } | null {
  const parts = cellule.split('·').map((p) => p.trim())
  if (parts.length !== 2) return null
  const cent = parts.find((p) => /\(100 ?g\)/.test(p))
  const dose = parts.find((p) => /\(dose\)/i.test(p))
  return cent && dose ? { cent, dose } : null
}

export function valeursComparables(valeurs: string | null | undefined, formatMeta?: string | null): ValeursComparables | null {
  const t = lireTableau(valeurs)
  if (!t) return null
  const quantite = doseDeFiche(valeurs, formatMeta)?.quantite
  let dose = quantite?.unite === 'g' ? quantite.valeur : null
  const parDose = vide()
  const pour100 = vide()

  const titres = t.entetes.slice(1)
  const iCent = titres.findIndex((e) => POUR_100.test(normTexte(e))) + 1
  const iDose = titres.findIndex((e) => doseDeTitre(e)?.quantite.unite === 'g') + 1

  // Clear Fusion : l'en-tête est « Portion | 24 g (2 mesures), ~20 doses ».
  const portion = !iCent && !iDose && /^(portion|dose)$/.test(normTexte(t.entetes[0])) ? GRAMMES.exec(normTexte(t.entetes[1] ?? '')) : null
  if (portion) dose = nombre(portion[1])

  for (const ligne of t.lignes) {
    const nom = normTexte(ligne.cellules[0] ?? '')
    const cle = CLES.find((c) => LIGNES[c].test(nom))
    if (!cle) continue
    const melange = deuxBases(ligne.cellules[1] ?? '')
    const cases: [Macros, string][] = melange
      ? [[pour100, melange.cent], [parDose, melange.dose]]
      : [
          ...(iCent ? [[pour100, ligne.cellules[iCent] ?? ''] as [Macros, string]] : []),
          ...(iDose ? [[parDose, ligne.cellules[iDose] ?? ''] as [Macros, string]] : []),
        ]
    for (const [cible, cellule] of cases) {
      cible[cle] ??= valeur(cellule, cle)
      const s = cle === 'glucides' ? SUCRES.exec(normTexte(cellule)) : null
      if (s) cible.sucres ??= nombre(s[1])
    }
  }

  // Une seule base sur la fiche : l'autre par règle de trois, avec le poids de la dose.
  if (dose) {
    for (const c of CLES) {
      if (pour100[c] === null && parDose[c] !== null) pour100[c] = (parDose[c]! / dose) * 100
      if (parDose[c] === null && pour100[c] !== null) parDose[c] = (pour100[c]! * dose) / 100
    }
  }
  const lu = CLES.some((c) => pour100[c] !== null || parDose[c] !== null)
  return lu ? { dose, parDose, pour100 } : null
}
