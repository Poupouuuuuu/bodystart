/** Suggestions du panier : jamais OstroVit ni une marque exclue, ni un produit à choix (22/12/2026). */
import { describe, expect, it, vi } from 'vitest'

const produit = (handle: string, vendor: string, plus: Record<string, unknown> = {}) => ({
  id: `gid://shopify/Product/${handle.length}`,
  handle,
  title: handle,
  vendor,
  productType: '',
  tags: [],
  featuredImage: null,
  priceRange: { minVariantPrice: { amount: '9.9', currencyCode: 'EUR' } },
  variants: { nodes: [{ id: `gid://shopify/ProductVariant/${handle.length}`, availableForSale: true }] },
  ...plus,
})
const nodes = [
  produit('vitamine-d3', 'Nutrimuscle'),
  produit('omega-3-ultra', 'OstroVit'),
  produit('magnesium-bisglycinate', 'OSTROVIT'),
  produit('zinc', 'Eric Favre'),
  produit('whey-a-parfums', 'Dedicated', { variants: { nodes: [{ id: 'a', availableForSale: true }, { id: 'b', availableForSale: true }] } }),
  produit('creatine-epuisee', 'Dedicated', { variants: { nodes: [{ id: 'c', availableForSale: false }] } }),
]
const parfum = (id: string, title: string, availableForSale = true) => ({ id, title, availableForSale, price: { amount: '2.9', currencyCode: 'EUR' }, image: null })
const crunch = vi.hoisted(() => ({ parfums: [] as unknown[], periodes: [] as unknown[] }))
vi.mock('@/lib/shopify', () => ({
  getProducts: vi.fn(async () => ({ nodes })),
  getProductByHandle: vi.fn(async () => ({ handle: 'crunch-bar-barre-proteinee', featuredImage: { url: 'crunch.png' }, variants: { nodes: crunch.parfums } })),
}))
vi.mock('@/lib/paliers/serveur', () => ({ lirePaliers: vi.fn(async () => ({ periodes: crunch.periodes })) }))

import { GET } from './route'

describe('GET /api/cross-sell', () => {
  it('écarte OstroVit, les marques exclues, les produits à choix et les ruptures, dans les deux listes', async () => {
    const r = await (await GET()).json()
    expect(r.items.map((i: { handle: string }) => i.handle)).toEqual(['vitamine-d3'])
    expect(r.petits.map((i: { handle: string }) => i.handle)).toEqual(['vitamine-d3'])
  })
  it('barre : un parfum en stock, jamais un de ceux qui servent de cadeau', async () => {
    crunch.periodes = [{ au: null, paliers: [{ type: 'cadeau', montant: 60, libelle: 'Crunch Bar offerte', variantes: [{ id: 'cadeau', nom: 'Crunch Bar Dark' }] }] }]
    crunch.parfums = [parfum('vide', 'Fudge Brownie', false), parfum('cadeau', 'Dark'), parfum('ok', 'Salted Caramel')]
    expect((await (await GET()).json()).barre).toEqual({ variantId: 'ok', nom: 'Crunch Bar', parfum: 'Salted Caramel', image: 'crunch.png', price: '2.9', currency: 'EUR' })
    crunch.parfums = [parfum('cadeau', 'Dark')]
    expect((await (await GET()).json()).barre).toBeNull()
  })
})
