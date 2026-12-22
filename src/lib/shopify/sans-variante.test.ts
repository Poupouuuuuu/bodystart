import { afterEach, describe, expect, it, vi } from 'vitest'

// Réponse réelle de Shopify pour Black Burn le 22/12/2026 : produit publié sur
// le site, variante non publiée. La fiche plantait (500) et arrêtait la mise en ligne.
const { shopifyFetch } = vi.hoisted(() => ({ shopifyFetch: vi.fn() }))
vi.mock('./client', () => ({ shopifyFetch, shopifyAdminFetch: vi.fn() }))

const zero = { amount: '0.0', currencyCode: 'EUR' }
const euros = (amount: string) => ({ amount, currencyCode: 'EUR' })
const produit = (handle: string, prix: string | null) => ({
  id: `gid://shopify/Product/${handle}`,
  handle,
  title: handle,
  availableForSale: prix !== null,
  tags: [],
  priceRange: { minVariantPrice: prix ? euros(prix) : zero, maxVariantPrice: prix ? euros(prix) : zero },
  variants: { nodes: prix ? [{ id: `gid://shopify/ProductVariant/${handle}`, availableForSale: true, price: euros(prix), selectedOptions: [] }] : [] },
})
const SANS = produit('black-burn-stim-free', null)
const AVEC = produit('cla-2400', '22.90')

describe('produit publié sans aucune variante', () => {
  afterEach(() => shopifyFetch.mockReset())

  it('fiche : absente, donc redirection ou 404, jamais une erreur', async () => {
    const { getProductByHandle } = await import('./index')
    shopifyFetch.mockResolvedValueOnce({ product: SANS })
    expect(await getProductByHandle('black-burn-stim-free')).toBeNull()
    shopifyFetch.mockResolvedValueOnce({ product: AVEC })
    expect((await getProductByHandle('cla-2400'))?.handle).toBe('cla-2400')
  })

  it('rayons, fiches construites à l’avance et plan du site : seulement les autres', async () => {
    const { getProducts, getSitemapProducts } = await import('./index')
    const page = { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [SANS, AVEC] }
    shopifyFetch.mockResolvedValueOnce({ products: page })
    expect((await getProducts()).nodes.map((p) => p.handle)).toEqual(['cla-2400'])
    shopifyFetch.mockResolvedValueOnce({ products: page })
    expect((await getSitemapProducts()).map((p) => p.handle)).toEqual(['cla-2400'])
  })
})
