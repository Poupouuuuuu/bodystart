import { describe, expect, it } from 'vitest'
import { valeursComparables } from './valeurs-comparables'

// Tableaux relevés dans Shopify le 22/12/2026, tels quels (lignes utiles).
const FICHES: Record<string, [valeurs: string, format: string | null]> = {
  'mutant-mass': ['Nutriment | Pour 280 g\nÉnergie | 1100 kcal (4600 kJ)\nProtéines | 56 g\nGlucides | 192 g (dont sucres 18 g)\nLipides | 12 g (dont saturés 6 g)', null],
  'metabolic-mass': [
    "Nutriment | Pour 150 g (1 dose) | Pour 100 g\nÉnergie | 592 kcal (2514 kJ) | 395 kcal (1676 kJ)\nProtéines | 42 g | 28 g\nGlucides | 99 g (dont sucres 7,5 g) | 66 g (dont sucres 5 g)\nLipides | 3,2 g (dont saturés 1,8 g) | 2,1 g (dont saturés 1,2 g)\nUne dose = 150 g (2 mesures), 40 doses par sac de 6 kg.",
    'Sac de 6 kg (40 doses de 150 g)',
  ],
  'critical-mass': ['Nutriment | Pour 240 g (1 dose)\nÉnergie | 917 kcal\nProtéines | 54,9 g\nGlucides | 153,8 g (dont sucres 80,8 g)\nLipides | 8,4 g\nUne dose = 240 g (4 mesures), 25 doses par sac de 6 kg.', 'Sac de 6 kg, 25 doses de 240 g'],
  'clear-fusion': ['Portion | 24 g (2 mesures), ~20 doses\nÉnergie | 358 kcal (100 g) · 86 kcal (dose)\nProtéines | 85 g (100 g) · 20 g (dose)\nGlucides | 3,6 g (100 g) · 0,9 g (dose)\ndont sucres | 0,6 g (100 g) · 0 g (dose)\nLipides | 0 g · 0 g', '500 g, environ 20 doses de 24 g (2 mesures)'],
  'clear-whey-isolate': [
    "Nutriment | Pour 30 g (1 dose) | Pour 100 g\nÉnergie | 109 kcal (455 kJ) | 362 kcal (1516 kJ)\nProtéines | 26 g | 86 g\nGlucides | 1,2 g (dont sucres 0,7 g) | 3,9 g (dont sucres 2,2 g)\nLipides | < 0,2 g (dont saturés 0,1 g) | < 0,5 g (dont saturés 0,2 g)\nUne dose = 30 g (1,5 mesure) dans 250-300 ml d'eau ; 16 doses par pot de 500 g.",
    'Pot de 500 g (16 doses de 30 g)',
  ],
  'iso-zero': ['Nutriment | Pour 30 g\nÉnergie | 110 kcal (462 kJ)\nProtéines | 25,4 g\nGlucides | 0,7 g (dont sucres 0,5 g)\nLipides | 0,7 g (dont saturés 0,4 g)', '1,5 kg'],
  'isolate-zero-per4m': [
    'Nutriment | Par dose (30 g)\nÉnergie | 458 kJ / 109 kcal\nMatières grasses | 0,1 g\nGlucides | 0,4 g\ndont sucres | 0 g\nProtéines | 27 g\nValeurs de la saveur Vanilla Creme.',
    '900 g (30 doses) ou 2 kg (66 doses)',
  ],
  'native-iso-blend': ['Pour 100 g (saveur Chocolat)\nÉnergie | 1544 kJ / 366 kcal\nMatières grasses | 1,69 g\nGlucides | 6,72 g\ndont sucres | 5,11 g\nProtéines | 79,7 g\nPar portion de 30 g : 23,9 g de protéines (Vanille : 23,3 g ; Choco-cookie : 23,0 g)', '900 g (30 doses) / 1,8 kg (60 doses)'],
  'sub-zero': ['Nutriment | Pour 1 dose (27 g)\nÉnergie | 99 kcal\nProtéines | 22 g\nGlucides | 1,2 g (dont sucres 0,9 g)\nMatières grasses | 0,7 g', '1 kg, environ 37 doses de 27 g'],
}
const lire = (k: string) => valeursComparables(...FICHES[k])!
const rond = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10)

describe('valeurs comparables, sur les vraies fiches', () => {
  it.each([
    // dose, protéines par dose, protéines pour 100 g, sucres pour 100 g, kcal par dose
    ['mutant-mass', 280, 56, 20, 6.4, 1100],
    ['metabolic-mass', 150, 42, 28, 5, 592],
    ['critical-mass', 240, 54.9, 22.9, 33.7, 917],
    ['clear-fusion', 24, 20, 85, 0.6, 86],
    ['clear-whey-isolate', 30, 26, 86, 2.2, 109],
    ['iso-zero', 30, 25.4, 84.7, 1.7, 110],
    ['isolate-zero-per4m', 30, 27, 90, 0, 109],
    ['native-iso-blend', 30, 23.9, 79.7, 5.1, 109.8],
    ['sub-zero', 27, 22, 81.5, 3.3, 99],
  ])('%s', (k, dose, protDose, prot100, sucres100, kcal) => {
    const v = lire(k)
    expect([v.dose, rond(v.parDose.proteines), rond(v.pour100.proteines), rond(v.pour100.sucres), rond(v.parDose.kcal)]).toEqual([dose, protDose, prot100, sucres100, kcal])
  })

  it('« < 0,5 g » : pas de valeur plutôt qu’une valeur fausse', () => {
    expect(lire('clear-whey-isolate').pour100.lipides).toBeNull()
  })

  it('fiche sans tableau, ou tableau sans macros : null', () => {
    expect(valeursComparables(null)).toBeNull()
    expect(valeursComparables('Nutriment | Par gélule\nMagnésium | 100 mg')).toBeNull()
  })
})
