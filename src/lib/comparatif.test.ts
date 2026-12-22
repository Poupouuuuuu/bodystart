import { describe, expect, it } from 'vitest'
import { lignesComparatif, nomsEnStock, type FicheComparable } from './comparatif'
import { descriptionSousRayon, getSousRayon, SOUS_RAYONS, titreSousRayon } from './sous-rayons'
import { SOUS_CATEGORIES } from './sous-categories'
import { BLOG_ARTICLES } from '@/content/blog'
import { CATEGORY_PAGES } from './categories'

// Valeurs, formats et prix relevés dans Shopify le 22/12/2026.
const fiche = (
  handle: string,
  title: string,
  formatMeta: string | null,
  valeurs: string,
  variantes: [format: string | null, prix: string, stock: boolean][]
): FicheComparable => ({
  handle,
  title,
  format: formatMeta ? { value: formatMeta } : null,
  valeurs: { value: valeurs },
  variants: {
    nodes: variantes.map(([f, amount, availableForSale], i) => ({
      id: String(i),
      availableForSale,
      price: { amount },
      selectedOptions: f ? [{ name: 'Saveur', value: `Parfum ${i}` }, { name: 'Poids', value: f }] : [{ name: 'Saveur', value: `Parfum ${i}` }],
    })),
  },
})

const GAINERS = [
  fiche('mutant-mass', 'Mutant Mass', null, 'Nutriment | Pour 280 g\nÉnergie | 1100 kcal (4600 kJ)\nProtéines | 56 g\nGlucides | 192 g', [
    ['2.27kg', '38.90', false],
    ['2.27kg', '38.90', true],
    ['6.8kg', '84.90', true],
  ]),
  fiche('metabolic-mass-gainer-6-kg', 'Metabolic Mass - Gainer 6 kg', 'Sac de 6 kg (40 doses de 150 g)', 'Nutriment | Pour 150 g (1 dose) | Pour 100 g\nÉnergie | 592 kcal | 395 kcal\nProtéines | 42 g | 28 g', [[null, '79.90', true]]),
  fiche('game-changer-mass-gainer-3-kg', 'Game Changer Mass - Gainer 3 kg', 'Pot de 3 kg (20 doses de 150 g)', 'Nutriment | Pour 150 g (1 dose) | Pour 100 g\nÉnergie | 599 kcal | 399 kcal\nProtéines | 48 g | 32 g', [[null, '49.90', true]]),
  fiche('critical-mass-gainer-6-kg', 'Critical Mass - Gainer 6 kg', 'Sac de 6 kg, 25 doses de 240 g', 'Nutriment | Pour 240 g (1 dose)\nÉnergie | 917 kcal\nProtéines | 54,9 g', [[null, '79.90', true]]),
]
const CLEAR = [
  fiche('clear-whey-isolate-500-g', 'Clear Whey Isolate - 500 g', 'Pot de 500 g (16 doses de 30 g)', 'Nutriment | Pour 30 g (1 dose) | Pour 100 g\nÉnergie | 109 kcal | 362 kcal\nProtéines | 26 g | 86 g', [[null, '34.90', true]]),
  fiche('clear-fusion-proteine-claire-amp-collagene', 'Clear Fusion - Protéine', '500 g, environ 20 doses de 24 g (2 mesures)', 'Portion | 24 g (2 mesures), ~20 doses\nÉnergie | 358 kcal (100 g) · 86 kcal (dose)\nProtéines | 85 g (100 g) · 20 g (dose)', [[null, '36.90', true]]),
]
const ISOLATES = [
  fiche('iso-zero-100-whey', 'Iso Zero 100% Whey', '1,5 kg', 'Nutriment | Pour 30 g\nÉnergie | 110 kcal\nProtéines | 25,4 g', [[null, '78.90', true]]),
  fiche(
    'isolate-zero-per4m-whey-isolate',
    'Isolate Zero PER4M - Whey Isolate',
    '900 g (30 doses) ou 2 kg (66 doses)',
    'Nutriment | Par dose (30 g)\nÉnergie | 458 kJ / 109 kcal\nProtéines | 27 g\nValeurs de la saveur Vanilla Creme. White Chocolate, Strawberry Creme et Caramel Biscuit : 26 g de protéines et 107 à 110 kcal par dose.\nPour 100 g (Vanilla Creme) : 365 kcal, 89 g de protéines, 1,2 g de glucides dont 0 g de sucres.',
    [['2kg', '89.90', true], ['900g', '49.90', true]]
  ),
  fiche('native-iso-blend', 'Native Iso Blend', '900 g (30 doses) / 1,8 kg (60 doses)', 'Pour 100 g (saveur Chocolat)\nÉnergie | 1544 kJ / 366 kcal\nProtéines | 79,7 g\nPar portion de 30 g : 23,9 g de protéines (Vanille : 23,3 g ; Choco-cookie : 23,0 g)', [['900 g', '47.90', true]]),
  fiche('sub-zero-corgenic-1-kg', 'Sub Zero Corgenic - Whey Isolate 1 kg', '1 kg, environ 37 doses de 27 g', 'Nutriment | Pour 1 dose (27 g)\nÉnergie | 99 kcal\nProtéines | 22 g\nValeurs de la saveur vanille (étiquette du fabricant). Pour 100 g : 81 g de protéines.', [[null, '54.90', true]]),
]
const lire = (fiches: FicheComparable[], slug: string) =>
  lignesComparatif(fiches, getSousRayon(slug)!).map((l) =>
    [l.nom, l.format, l.dose, l.proteines, l.kcal, l.prix, ...(l.prixEnergie ? [l.prixEnergie] : [])].map((x) => x?.replace(/[\u00a0\u202f]/g, ' ')).join(' | ')
  )

describe('comparatif, sur les vraies fiches', () => {
  it('gainers : par dose, doses entières, triés au prix pour 1 000 kcal, Critical Mass hors tableau', () => {
    expect(lire(GAINERS, 'gainers')).toEqual([
      'Mutant Mass | 6,8 kg | 280 g | 56 g | 1 100 kcal | 3,54 € | 3,22 €',
      'Metabolic Mass | 6 kg | 150 g | 42 g | 592 kcal | 2,00 € | 3,37 €',
      'Game Changer Mass | 3 kg | 150 g | 48 g | 599 kcal | 2,50 € | 4,17 €',
      'Mutant Mass | 2,27 kg | 280 g | 56 g | 1 100 kcal | 4,86 € | 4,42 €',
    ])
  })

  it('clear whey', () => {
    expect(lire(CLEAR, 'clear-whey')).toEqual(['Clear Fusion | 500 g | 24 g | 20 g | 86 kcal | 1,85 €', 'Clear Whey Isolate | 500 g | 30 g | 26 g | 109 kcal | 2,18 €'])
  })

  it('isolates : pour 30 g, au prorata', () => {
    expect(lire(ISOLATES, 'whey-isolate')).toEqual([
      'Isolate Zero PER4M | 2 kg | 30 g | 26 à 27 g | 109 kcal | 1,35 €',
      'Iso Zero 100% Whey | 1,5 kg | 30 g | 25,4 g | 110 kcal | 1,58 €',
      'Native Iso Blend | 900 g | 30 g | 23,9 g | 110 kcal | 1,60 €',
      'Sub Zero Corgenic | 1 kg | 30 g | 24,4 g | 110 kcal | 1,65 €',
      'Isolate Zero PER4M | 900 g | 30 g | 26 à 27 g | 109 kcal | 1,66 €',
    ])
  })

  it('un format épuisé, puis un produit épuisé, sortent du tableau', () => {
    const [mutant, ...autres] = GAINERS
    const sans = (garde: RegExp) => ({ ...mutant, variants: { nodes: mutant.variants.nodes.map((v) => ({ ...v, availableForSale: garde.test(v.selectedOptions[1].value) })) } })
    expect(lire([sans(/6\.8/), ...autres], 'gainers').filter((l) => l.startsWith('Mutant'))).toHaveLength(1)
    expect(lire([sans(/jamais/), ...autres], 'gainers').filter((l) => l.startsWith('Mutant'))).toHaveLength(0)
  })

  it('gainer sans calories lisibles : dernière ligne, case vide', () => {
    const sansKcal = { ...GAINERS[1], valeurs: { value: 'Nutriment | Pour 150 g (1 dose)\nProtéines | 42 g' } }
    const l = lignesComparatif([sansKcal, GAINERS[2]], getSousRayon('gainers')!)
    expect(l.map((x) => [x.nom, x.prixEnergie === null])).toEqual([['Game Changer Mass', false], ['Metabolic Mass', true]])
  })

  it('fiche sans valeurs : pas de ligne', () => {
    expect(lire([{ ...GAINERS[0], valeurs: null }], 'gainers')).toEqual([])
  })
})

describe('pages de famille', () => {
  it('textes : title ≤ 60, description ≤ 155 avec ou sans noms, aucun tiret long, aucun prix', () => {
    for (const s of SOUS_RAYONS) {
      for (const n of [0, 3]) expect([...titreSousRayon(s, n)].length, s.slug).toBeLessThanOrEqual(60)
      // Rien en stock : ni « en stock », ni comparaison promise.
      expect(`${titreSousRayon(s, 0)} ${descriptionSousRayon(s, [], false)}`).not.toMatch(/en stock|compar/i)
      const descriptions = [descriptionSousRayon(s, []), descriptionSousRayon(s, ['Produit au nom très long', 'Un autre', 'Un troisième produit', 'Un quatrième encore'])]
      for (const d of descriptions) expect([...d].length, d).toBeLessThanOrEqual(155)
      const textes = [s.metaTitle, s.h1, s.definition, ...descriptions, ...s.faq.flatMap((f) => [f.q, f.a]), ...(s.notes ?? []).map((n) => n.texte)]
      for (const t of textes) expect(t, s.slug).not.toMatch(/[–—€]/)
    }
  })

  it('la description cite les produits en stock, noms courts', () => {
    const produits = [
      { handle: 'mutant-mass', title: 'Mutant Mass', availableForSale: true },
      { handle: 'metabolic-mass-gainer-6-kg', title: 'Metabolic Mass - Gainer 6 kg', availableForSale: true },
      { handle: 'game-changer-mass-gainer-3-kg', title: 'Game Changer Mass - Gainer 3 kg', availableForSale: false },
    ]
    const s = getSousRayon('gainers')!
    expect(descriptionSousRayon(s, nomsEnStock(produits, s))).toBe(
      'Gainers en stock à Coignières : Mutant Mass, Metabolic Mass. Protéines, calories et prix par dose comparés. Click & Collect gratuit.'
    )
  })

  it('adresses libres, familles et guides existants', () => {
    for (const s of SOUS_RAYONS) {
      expect(CATEGORY_PAGES.map((c) => c.slug)).not.toContain(s.slug)
      expect(SOUS_CATEGORIES.proteines.map((f) => f.key)).toContain(s.famille)
      const guides = [...s.guides.map((g) => g.slug), ...s.faq.flatMap((f) => (f.lien ? [f.lien.href.replace('/blog/', '')] : []))]
      for (const g of guides) expect(BLOG_ARTICLES.map((a) => a.slug), g).toContain(g)
    }
  })
})
