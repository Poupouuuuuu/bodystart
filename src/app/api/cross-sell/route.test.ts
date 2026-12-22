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
vi.mock('@/lib/shopify', () => ({ getProducts: vi.fn(async () => ({ nodes })) }))
vi.mock('@/lib/paliers/serveur', () => ({ lirePaliers: vi.fn(async () => ({ periodes: [] })) }))

import { GET } from './route'

describe('GET /api/cross-sell', () => {
  it('écarte OstroVit, les marques exclues, les produits à choix et les ruptures, dans les deux listes', async () => {
    const r = await (await GET()).json()
    expect(r.items.map((i: { handle: string }) => i.handle)).toEqual(['vitamine-d3'])
    expect(r.petits.map((i: { handle: string }) => i.handle)).toEqual(['vitamine-d3'])
  })
})
