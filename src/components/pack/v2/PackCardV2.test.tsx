// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import type { ShopifyProduct } from '@/lib/shopify/types'
import PackCardV2 from './PackCardV2'

afterEach(cleanup)

const image = { url: 'https://cdn.shopify.com/pot.png', altText: null, width: 800, height: 800 }
const composant = (titre: string, quantity: number) => ({
  quantity,
  productVariant: { title: '500g', image, product: { id: titre, title: titre, handle: titre, featuredImage: image, metafields: [] } },
})
const pack = (composants: ReturnType<typeof composant>[], barre: string | null = null) =>
  ({
    id: 'gid://shopify/Product/1', handle: 'pack', title: 'Pack', description: '', productType: 'Pack', tags: ['pack'], availableForSale: true, featuredImage: null, metafields: [],
    variants: { nodes: [{ id: 'v', price: { amount: '99.90', currencyCode: 'EUR' }, compareAtPrice: barre ? { amount: barre, currencyCode: 'EUR' } : null, requiresComponents: true, components: { nodes: composants } }] },
  }) as unknown as ShopifyProduct
const lu = (p: ShopifyProduct) => render(<PackCardV2 product={p} />).container.textContent!.replace(/\u00a0|\u202f/g, ' ')

describe('carte d’un pack', () => {
  it('compte les quantités : trois pots de la même créatine font 3 produits', () => {
    expect(lu(pack([composant('creatine', 3)]))).toContain('3 produits inclus')
    expect(lu(pack([composant('collagene', 1), composant('omega-3', 1)]))).toContain('2 produits inclus')
  })
  it('aucun prix barré ni « Économise » sans prix comparé dans Shopify', () => {
    const { container } = render(<PackCardV2 product={pack([composant('creatine', 3)])} />)
    expect(container.querySelector('.line-through')).toBeNull()
    expect(container.textContent).not.toContain('Économise')
  })
})
