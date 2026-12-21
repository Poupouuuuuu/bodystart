import { describe, it, expect } from 'vitest'
import { parseAmbassadorOrderLines } from './ambassador-order'

describe('parseAmbassadorOrderLines', () => {
  it('montant net par ligne, cartes cadeaux écartées', () => {
    expect(
      parseAmbassadorOrderLines({
        line_items: [
          { product_id: 1, price: '30.00', quantity: 2, discount_allocations: [{ amount: '9.00' }] },
          { product_id: 2, price: '50.00', quantity: 1, gift_card: true },
          { product_id: null, price: '5.00', quantity: null, gift_card: false },
        ],
      })
    ).toEqual([
      { productId: '1', linePostDiscountCents: 5100 },
      { productId: null, linePostDiscountCents: 500 },
    ])
  })
  it('commande sans lignes : vide', () => {
    expect(parseAmbassadorOrderLines({})).toEqual([])
  })
})
