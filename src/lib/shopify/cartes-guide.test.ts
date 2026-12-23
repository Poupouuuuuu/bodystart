import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BlogArticle } from '@/lib/blog'

const { produitsParHandles, getProducts } = vi.hoisted(() => ({ produitsParHandles: vi.fn(), getProducts: vi.fn() }))
vi.mock('./vedettes', () => ({ produitsParHandles }))
vi.mock('./index', () => ({ getProducts }))
vi.mock('@/lib/offres-cartes', () => ({ offresDesCartes: async () => null }))
import { cartesDuGuide } from './cartes-guide'

const guide = (products: string[], texte = '', categorie = 'pre-workout') =>
  ({
    products: products.map((handle) => ({ handle, label: handle })),
    sections: [{ title: '', blocks: [{ type: 'p', text: texte }] }],
    faq: [],
    categories: [{ slug: categorie, label: '' }],
  }) as unknown as BlogArticle
const p = (handle: string, enStock = true) => ({ handle, availableForSale: enStock })
const noms = (c: Awaited<ReturnType<typeof cartesDuGuide>>) => c.produits.map((x) => x.handle)

describe('cartes produit d’un guide', () => {
  beforeEach(() => vi.resetAllMocks())
  it('produits cités (liste, puis texte), en stock d’abord, retirés du site absents', async () => {
    produitsParHandles.mockImplementation(async (h: string[]) => h.map((x) => (x === 'retire' ? null : p(x, x !== 'epuise'))))
    expect(noms(await cartesDuGuide(guide(['epuise', 'a', 'retire'], 'voir [B](/products/b)')))).toEqual(['a', 'b', 'epuise'])
    expect(getProducts).not.toHaveBeenCalled()
  })
  it('aucun produit cité : le rayon du guide, en stock seulement', async () => {
    getProducts.mockResolvedValue({ nodes: [p('x'), p('y', false), p('z')] })
    const c = await cartesDuGuide(guide([]))
    expect([c.titre, ...noms(c)]).toEqual(['En stock au rayon Pré-workout', 'x', 'z'])
    expect(getProducts.mock.calls[0][0].query).toContain("product_type:'Pré-workout'")
  })
  it('Shopify illisible : liste vide, la page garde ses liens', async () => {
    produitsParHandles.mockRejectedValue(new Error('panne'))
    expect(noms(await cartesDuGuide(guide(['a'])))).toEqual([])
  })
})
