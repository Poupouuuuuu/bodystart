import { describe, expect, it } from 'vitest'
import { ONGLETS, PAR_ONGLET, plusVendus, produitsParOnglet } from './accueil-rayons'

const p = (
  handle: string,
  productType: string,
  o: { vendor?: string; tags?: string[]; stock?: boolean; epuise?: true; carte?: boolean } = {}
) => ({
  handle,
  productType,
  vendor: o.vendor ?? 'Marque',
  tags: o.tags ?? [],
  availableForSale: o.stock ?? true,
  isGiftCard: o.carte ?? false,
  carte: { epuise: o.epuise },
})
const handles = (l: { handle: string }[]) => l.map((x) => x.handle)

describe('plusVendus', () => {
  it('ordre des ventes, barres et boissons en fin de rangée', () => {
    const ventes = [p('barre', 'Barres protéinées'), p('canette', 'Boissons'), p('creatine', 'Créatine'), p('whey', 'Protéines')]
    expect(handles(plusVendus(ventes, []))).toEqual(['creatine', 'whey', 'barre', 'canette'])
  })
  it('coupe avant de ranger : une barre ne prend pas la place d’un produit plus vendu', () => {
    const ventes = [p('whey', 'Protéines'), p('creatine', 'Créatine'), p('barre', 'Barres protéinées')]
    expect(handles(plusVendus(ventes, [], 2))).toEqual(['whey', 'creatine'])
  })
  it('écarte épuisés, OstroVit, carte cadeau, packs et accessoires', () => {
    const ventes = [
      p('epuise', 'Protéines', { stock: false }),
      p('precommande', 'Protéines', { epuise: true }),
      p('omega', 'Santé', { vendor: 'OstroVit' }),
      p('carte', '', { carte: true }),
      p('pack', 'Pack'),
      p('shaker', 'Accessoires', { tags: ['shaker'] }),
      p('whey', 'Protéines'),
    ]
    expect(handles(plusVendus(ventes, ['omega', 'carte']))).toEqual(['whey'])
  })
  it('marque écartée des blocs automatiques : seulement si Gestion l’a choisie', () => {
    const ventes = [p('iso', 'Protéines', { vendor: 'Eric Favre' }), p('autre', 'Protéines', { vendor: 'Eric Favre' })]
    expect(handles(plusVendus(ventes, ['iso']))).toEqual(['iso'])
  })
})

describe('produitsParOnglet', () => {
  it('range chaque famille dans son onglet, vedettes d’abord', () => {
    const ventes = [
      p('whey-a', 'Protéines'),
      p('mass', 'Protéines', { tags: ['gainer'] }),
      p('whey-b', 'Protéines'),
      p('riz', 'Glucides'),
      p('eaa', 'Acides aminés'),
      p('creatine', 'Créatine'),
      p('barre', 'Barres protéinées'),
      p('canette', 'Boissons'),
      p('omega', 'Santé'),
    ]
    const r = produitsParOnglet(ventes, ['whey-b'])
    expect(handles(r.proteines)).toEqual(['whey-b', 'whey-a'])
    expect(handles(r.creatine)).toEqual(['eaa', 'creatine'])
    expect(handles(r.masse)).toEqual(['mass', 'riz'])
    expect(handles(r.collations)).toEqual(['barre', 'canette'])
  })
  it('au plus 8 cartes, une entrée par onglet même vide', () => {
    const r = produitsParOnglet(Array.from({ length: 12 }, (_, i) => p(`w${i}`, 'Protéines')), [])
    expect(r.proteines).toHaveLength(PAR_ONGLET)
    expect(Object.keys(r)).toEqual(ONGLETS.map((o) => o.cle))
    expect(r.masse).toEqual([])
  })
})
