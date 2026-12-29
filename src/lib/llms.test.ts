import { describe, it, expect } from 'vitest'
import { ANTIDOPAGE } from './antidopage'
import { buildLlmsTxt, euros, isLlmsEligible, type LlmsProduct } from './llms'

const price = (amount: string, from = false) => ({
  price: { amount, currencyCode: 'EUR' },
  compareAt: null,
  discountPct: null,
  from,
})
const p = (over: Partial<LlmsProduct>): LlmsProduct => ({
  title: 'Produit',
  handle: 'produit',
  vendor: 'Nutrimuscle',
  productType: 'Protéines',
  availableForSale: true,
  createdAt: '2026-01-01T00:00:00Z',
  cardPrice: price('23.9', true),
  ...over,
})

const POOL: LlmsProduct[] = [
  p({ title: 'Whey Native Protimuscle', handle: 'whey-native-protimuscle' }),
  p({ title: 'Micronized Creatine Monohydrate', handle: 'creatine-dedicated', vendor: 'Dedicated', productType: 'Créatine', cardPrice: price('36.9'), createdAt: '2026-10-01T00:00:00Z' }),
  p({ title: 'Créatine FN', handle: 'creatine-fn', vendor: 'French Nutrition', productType: 'Créatine' }),
  p({ title: 'Iso Zero', handle: 'iso-zero', vendor: 'Eric Favre' }),
  p({ title: 'Pump', handle: 'pump', vendor: 'Warrior', productType: 'Pré-workout' }),
  p({ title: 'Fat Burner', handle: 'fat-burner', vendor: 'DY Nutrition', productType: 'Brûleur' }),
  p({ title: 'Pack Séance', handle: 'pack-seance', productType: 'Pack' }),
  p({ title: 'Épuisé', handle: 'epuise', availableForSale: false }),
  p({ title: 'Shaker 700 ml', handle: 'shaker', vendor: 'Skill Nutrition', productType: 'Accessoires', tags: ['shaker'], cardPrice: price('6.9') }),
]

describe('llms.txt', () => {
  const txt = buildLlmsTxt(POOL, 'https://bodystart-nutrition.fr/')

  it('ne liste que les produits en vente, hors marques exclues, réserve et packs', () => {
    expect(POOL.filter(isLlmsEligible).map((x) => x.handle)).toEqual(['whey-native-protimuscle', 'creatine-dedicated', 'shaker'])
    for (const h of ['creatine-fn', 'iso-zero', 'pump', 'fat-burner', 'pack-seance', 'epuise']) {
      expect(txt).not.toContain(`/products/${h})`)
    }
  })

  it('prix réel, « dès » quand les variantes diffèrent, URL du site', () => {
    expect(txt).toContain('- [Whey Native Protimuscle (Nutrimuscle)](https://bodystart-nutrition.fr/products/whey-native-protimuscle): dès 23,90 €')
    expect(txt).toContain('- [Micronized Creatine Monohydrate (Dedicated)](https://bodystart-nutrition.fr/products/creatine-dedicated): 36,90 €')
  })

  it('produits rangés sous leur catégorie, le reste à part', () => {
    expect(txt.indexOf('### Protéines')).toBeLessThan(txt.lastIndexOf('whey-native-protimuscle): dès'))
    expect(txt.indexOf('### Accessoires')).toBeLessThan(txt.lastIndexOf('/products/shaker'))
  })

  it('nouveautés : la plus récente en premier', () => {
    const section = txt.slice(txt.indexOf('## Nouveautés'), txt.indexOf('## Produits en stock'))
    expect(section.indexOf('creatine-dedicated')).toBeLessThan(section.indexOf('whey-native-protimuscle'))
  })

  it('pas de catégorie de la réserve, ni de marque en arrêt, ni de tiret long', () => {
    expect(txt).not.toContain('/categories/pre-workout')
    expect(txt).not.toContain('/categories/bruleurs')
    expect(txt).not.toContain('/categories/boosters')
    expect(txt).not.toContain('French Nutrition')
    expect(txt).not.toMatch(/[—–]/)
    expect(txt).toContain('[Parrainage](https://bodystart-nutrition.fr/parrainage): 5 € pour ton filleul et 5 € pour toi')
    // Ancienne règle du parrainage, finie le 23/12/2026.
    expect(txt).not.toMatch(/10 € dès 60 €|à vie/)
    expect(txt).toContain('[Cagnotte](https://bodystart-nutrition.fr/cagnotte): 3 % de chaque achat')
    expect(txt).toContain('[Guide conseil](https://bodystart-nutrition.fr/conseil)')
  })

  it('horaires : ouvert les jours fériés, fermé le dimanche (décision du 02/11/2026)', () => {
    expect(txt).toContain('du lundi au samedi, de 11 h à 19 h, jours fériés compris ; fermé le dimanche, même quand un jour férié tombe un dimanche.')
  })

  it('horaires des fêtes : présents jusqu’au 03/01 au soir, puis retirés seuls', () => {
    const avant = buildLlmsTxt(POOL, 'https://bodystart-nutrition.fr/', new Date('2026-12-10T10:00:00Z'))
    const ligne = avant.split('\n').find((l) => l.startsWith('Horaires des fêtes'))!
    expect(ligne).toContain('Horaires des fêtes : mercredi 30/12 : 11 h à 19 h ; ')
    expect(ligne).toContain('du jeudi 31/12 au dimanche 03/01 : fermé ; lundi 04/01 : réouverture à 11 h')
    expect(ligne).toContain('Exception aux jours fériés : fermé le 01/01.')
    expect(ligne).not.toMatch(/\u00a0|[–—]/)
    const apres = buildLlmsTxt(POOL, 'https://bodystart-nutrition.fr/', new Date('2027-01-03T23:00:01Z'))
    expect(apres).not.toContain('Horaires des fêtes')
  })

  it('zone desservie : les 12 communes avec trajet, livraison locale vérifiée', () => {
    expect(txt).toContain('## Zone desservie')
    expect(txt).toContain("agglomération de Saint-Quentin-en-Yvelines")
    expect(txt).toContain('- Maurepas (78310) : 4,4 km, environ 7 min, par la N10. Le magasin FitnessBoutique de Maurepas')
    expect(txt).toContain('Guide : [Nutrition sportive à Maurepas : où acheter](https://bodystart-nutrition.fr/blog/nutrition-sportive-maurepas-ou-acheter).')
    expect(txt).toContain('- Magny-les-Hameaux (78114)')
    expect(txt).toContain('dans une partie de Montigny-le-Bretonneux et de Plaisir')
  })

  it('sans produits (Shopify indisponible au build) : pas de section produits', () => {
    const vide = buildLlmsTxt([], 'https://bodystart-nutrition.fr')
    expect(vide).not.toContain('## Produits en stock')
    expect(vide).toContain('## Guides')
  })

  it('format des euros', () => {
    expect(euros('2.9')).toBe('2,90 €')
  })
})

describe('antidopage (information bs_antidopage, mot pour mot)', () => {
  it('dans llms.txt : les deux seuls produits qui portent une mention', () => {
    const txt = buildLlmsTxt([], 'https://exemple.fr')
    expect(txt).toContain(`## ${ANTIDOPAGE.question}\n\n${ANTIDOPAGE.reponse}\n`)
    expect(ANTIDOPAGE.reponse.match(/^- /gm)).toHaveLength(2)
    expect(ANTIDOPAGE.reponse).toContain('NF EN 17444')
  })
})
