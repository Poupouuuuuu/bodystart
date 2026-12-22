import { describe, it, expect } from 'vitest'
import { estPackCatalogue, lienPage, nombreDePages, numeroDePage, ordreRecommande, pageCatalogue, PAR_PAGE, vedettesDabord } from './catalogue'

const produits = Array.from({ length: 30 }, (_, i) => ({ handle: `p${i}`, availableForSale: i !== 1 }))

describe('pagination du catalogue', () => {
  it('12 par page, dernière page partielle, page inexistante → null', () => {
    expect(PAR_PAGE).toBe(12)
    expect(nombreDePages(30)).toBe(3)
    expect(nombreDePages(0)).toBe(1)
    expect(pageCatalogue(produits, 1)).toHaveLength(12)
    expect(pageCatalogue(produits, 3)?.map((p) => p.handle)).toEqual(produits.slice(24).map((p) => p.handle))
    expect(pageCatalogue(produits, 4)).toBeNull()
    expect(pageCatalogue(produits, 0)).toBeNull()
  })
  it('même ordre que la vue par défaut : épuisés en fin de liste', () => {
    const ordre = ordreRecommande(produits)
    expect(ordre.at(-1)?.handle).toBe('p1')
    expect(ordre[1].handle).toBe('p2')
  })
  it('« Recommandés » : une barre et une boisson au plus, en 11e et 12e, ni accessoire ni carte cadeau dans les 12 premiers', () => {
    const p = (handle: string, productType: string, plus: object = {}) => ({ handle, productType, availableForSale: true, ...plus })
    const pots = Array.from({ length: 14 }, (_, i) => p(`pot-${i}`, 'Protéines'))
    const ventes = [
      p('shaker-offert', 'Accessoires', { tags: ['shaker'] }),
      p('barre-1', 'Barres protéinées'),
      p('canette-1', 'Boissons'),
      p('carte', 'Carte cadeau', { isGiftCard: true }),
      ...pots.slice(0, 5),
      p('cookie', 'Snacks'),
      p('canette-2', 'Boissons'),
      p('fini', 'Protéines', { availableForSale: false }),
      p('precommande', 'Protéines', { carte: { epuise: true as const } }),
      ...pots.slice(5),
    ]
    const ordre = ordreRecommande(ventes).map((x) => x.handle)
    expect(ordre.slice(0, 12)).toEqual([...pots.slice(0, 10).map((x) => x.handle), 'barre-1', 'canette-1'])
    // Les autres suivent dans l'ordre des ventes, rien n'est caché ; épuisés en dernier.
    expect(ordre.slice(12)).toEqual(['shaker-offert', 'carte', 'cookie', 'canette-2', ...pots.slice(10).map((x) => x.handle), 'fini', 'precommande'])
  })
  it('« Recommandés » : sans boisson, un pot de plus ; peu de produits, aucun perdu', () => {
    const p = (handle: string, productType: string) => ({ handle, productType })
    const pots = Array.from({ length: 13 }, (_, i) => p(`pot-${i}`, 'Protéines'))
    expect(ordreRecommande([p('barre', 'Snacks'), ...pots])[11].handle).toBe('barre')
    expect(ordreRecommande([p('canette', 'Boissons'), p('pot', 'Protéines')]).map((x) => x.handle)).toEqual(['pot', 'canette'])
  })
  it('liens : la page 1 est /products', () => {
    expect(lienPage(1)).toBe('/products')
    expect(lienPage(2)).toBe('/products/page/2')
  })
  it('numéro lu dans l’URL : une seule forme par page', () => {
    expect(numeroDePage('2')).toBe(2)
    expect(numeroDePage('10')).toBe(10)
    for (const brut of ['1', '02', '2.5', 'abc', '', '-3']) expect(numeroDePage(brut)).toBeNull()
  })
  it('pack = type Pack seulement (Hit Pack Complex, tagué « pack », reste au catalogue)', () => {
    expect(estPackCatalogue({ productType: 'Pack' })).toBe(true)
    expect(estPackCatalogue({ productType: 'Santé' })).toBe(false)
  })
})

describe('vedettesDabord (vue par défaut, 28/11/2026)', () => {
  const p = (handle: string, dispo = true, epuise = false) => ({
    handle,
    availableForSale: dispo,
    ...(epuise ? { carte: { epuise: true as const } } : {}),
  })
  const ventes = [p('crunch-bar'), p('abe'), p('whey-native'), p('creatine-dedicated'), p('iso-zero', false), p('mutant-mass'), p('shaker')]

  it('vedettes en stock en tête, dans l’ordre du metafield, puis le reste par ventes', () => {
    const ordre = vedettesDabord(ventes, ['creatine-dedicated', 'whey-native', 'iso-zero', 'mutant-mass']).map((x) => x.handle)
    expect(ordre).toEqual(['creatine-dedicated', 'whey-native', 'mutant-mass', 'crunch-bar', 'abe', 'iso-zero', 'shaker'])
  })
  it('ignore les vedettes absentes, épuisées, en précommande ou citées deux fois', () => {
    const avecPrecommande = [...ventes, p('game-changer', true, true)]
    const ordre = vedettesDabord(avecPrecommande, ['pack-gamer', 'whey-native', 'whey-native', 'game-changer']).map((x) => x.handle)
    expect(ordre[0]).toBe('whey-native')
    expect(ordre.filter((h) => h === 'whey-native')).toHaveLength(1)
    expect(ordre).toHaveLength(avecPrecommande.length)
  })
  it('sans vedettes : ordre des ventes inchangé', () => {
    expect(vedettesDabord(ventes, [])).toEqual(ventes)
  })
  it('pages de 12 : aucun produit en double ni perdu', () => {
    const catalogue = Array.from({ length: 113 }, (_, i) => p(`produit-${i}`, i % 9 !== 0))
    const ordre = ordreRecommande(vedettesDabord(catalogue, ['produit-50', 'produit-9', 'produit-3', 'produit-112']))
    const pages = Array.from({ length: nombreDePages(ordre.length) }, (_, i) => pageCatalogue(ordre, i + 1) ?? [])
    const vus = pages.flat().map((x) => x.handle)
    expect(vus).toHaveLength(113)
    expect(new Set(vus).size).toBe(113)
    expect(vus.slice(0, 3)).toEqual(['produit-50', 'produit-3', 'produit-112'])
  })
})
