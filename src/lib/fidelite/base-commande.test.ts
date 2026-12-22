import { describe, expect, it } from 'vitest'
import {
  baseDeCagnotte,
  ErreurBaseCommande,
  montantPayeEnCarteCadeauCents,
  payeeEnCarteCadeau,
  type CommandeShopify,
} from './base-commande'

describe('baseDeCagnotte (CGV 12.2)', () => {
  it('somme prix × quantité des lignes produits, sans la livraison', () => {
    const commande = {
      line_items: [
        { price: '39.90', quantity: 2, gift_card: false, discount_allocations: [] },
        { price: '12.50', quantity: 1, gift_card: false, discount_allocations: [] },
      ],
      shipping_lines: [{ price: '4.90' }],
      subtotal_price: '92.30',
      payment_gateway_names: ['shopify_payments'],
    }
    const d = baseDeCagnotte(commande)
    expect(d.baseCents).toBe(9230)
    expect(d.produitsCents).toBe(9230)
    expect(d.remisesCents).toBe(0)
    expect(d.ecartSousTotalCents).toBe(0)
  })

  it('retire toutes les remises réparties sur les lignes (code, cagnotte en remise, cadeau de palier)', () => {
    const commande = {
      line_items: [
        // code -10 % + 5 € de cagnotte en remise sur la commande, répartis par Shopify
        { price: '50.00', quantity: 1, discount_allocations: [{ amount: '5.00' }, { amount: '3.13' }] },
        { price: '30.00', quantity: 1, discount_allocations: [{ amount: '3.00' }, { amount: '1.87' }] },
        // cadeau d'un palier : remise de 100 %
        { price: '2.90', quantity: 1, discount_allocations: [{ amount: '2.90' }] },
      ],
      subtotal_price: '67.00',
    }
    const d = baseDeCagnotte(commande)
    expect(d.baseCents).toBe(6700)
    expect(d.remisesCents).toBe(1590)
    expect(d.ecartSousTotalCents).toBe(0)
  })

  it('exclut une carte cadeau achetée dans la commande', () => {
    const commande = {
      line_items: [
        { price: '50.00', quantity: 1, gift_card: true, discount_allocations: [] },
        { price: '24.90', quantity: 1, gift_card: false, discount_allocations: [] },
      ],
      subtotal_price: '74.90',
      payment_gateway_names: ['shopify_payments'],
    }
    const d = baseDeCagnotte(commande)
    expect(d.baseCents).toBe(2490)
    expect(d.cartesCadeauAcheteesCents).toBe(5000)
    expect(d.ecartSousTotalCents).toBe(0)
  })

  it('retire la part payée en carte cadeau (transactions REST, seuls les paiements réussis)', () => {
    const commande = {
      line_items: [{ price: '60.00', quantity: 1, discount_allocations: [] }],
      subtotal_price: '60.00',
      payment_gateway_names: ['gift_card', 'shopify_payments'],
    }
    const transactions = [
      { gateway: 'gift_card', kind: 'sale', status: 'success', amount: '20.00' },
      { gateway: 'gift_card', kind: 'sale', status: 'failure', amount: '20.00' },
      { gateway: 'gift_card', kind: 'refund', status: 'success', amount: '5.00' },
      { gateway: 'shopify_payments', kind: 'sale', status: 'success', amount: '44.90' },
    ]
    const d = baseDeCagnotte(commande, transactions)
    expect(d.payeEnCarteCadeauCents).toBe(2000)
    expect(d.baseCents).toBe(4000)
  })

  it('lit aussi les transactions GraphQL (amountSet, SALE, SUCCESS)', () => {
    expect(
      montantPayeEnCarteCadeauCents([
        { gateway: 'gift_card', kind: 'SALE', status: 'SUCCESS', amountSet: { shopMoney: { amount: '15.5' } } },
        { gateway: 'gift_card', kind: 'AUTHORIZATION', status: 'SUCCESS', amountSet: { shopMoney: { amount: '99.0' } } },
        { gateway: 'gift_card', kind: 'CAPTURE', status: 'SUCCESS', amountSet: { shopMoney: { amount: '4.5' } } },
      ])
    ).toBe(2000)
  })

  it('une commande payée en cagnotte et carte cadeau a une base nulle (interprétation c)', () => {
    const commande = {
      line_items: [{ price: '40.00', quantity: 1, discount_allocations: [{ amount: '10.00' }] }],
      subtotal_price: '30.00',
      payment_gateway_names: ['gift_card'],
    }
    const transactions = [{ gateway: 'gift_card', kind: 'sale', status: 'success', amount: '34.90' }]
    expect(baseDeCagnotte(commande, transactions).baseCents).toBe(0)
  })

  it('exige les transactions quand la commande a été payée en carte cadeau', () => {
    const commande = {
      line_items: [{ price: '60.00', quantity: 1 }],
      payment_gateway_names: ['Gift_Card'],
    }
    expect(payeeEnCarteCadeau(commande)).toBe(true)
    expect(() => baseDeCagnotte(commande)).toThrow(ErreurBaseCommande)
    expect(baseDeCagnotte(commande, []).baseCents).toBe(6000)
  })

  it('peut compter la part payée en carte cadeau (option, si la cagnotte est une remise)', () => {
    const commande = {
      line_items: [{ price: '60.00', quantity: 1 }],
      payment_gateway_names: ['gift_card'],
    }
    const d = baseDeCagnotte(commande, null, { compterPayeEnCarteCadeau: true })
    expect(d.baseCents).toBe(6000)
    expect(d.payeEnCarteCadeauCents).toBe(0)
  })

  it('lit total_discount seulement sans discount_allocations', () => {
    const commande = {
      line_items: [
        { price: '20.00', quantity: 2, total_discount: '4.00' },
        { price: '20.00', quantity: 1, total_discount: '9.00', discount_allocations: [{ amount: '2.00' }] },
      ],
    }
    expect(baseDeCagnotte(commande).baseCents).toBe(5400)
  })

  it('signale un écart avec subtotal_price, sans changer la base', () => {
    const commande = {
      line_items: [{ price: '50.00', quantity: 1, discount_allocations: [] }],
      subtotal_price: '45.00',
    }
    const d = baseDeCagnotte(commande)
    expect(d.baseCents).toBe(5000)
    expect(d.ecartSousTotalCents).toBe(-500)
    expect(baseDeCagnotte({ line_items: [] }).ecartSousTotalCents).toBeNull()
  })

  it('reste à 0 ou au-dessus sur des données abîmées', () => {
    const commande = {
      line_items: [
        null,
        { price: null, quantity: 3 },
        { price: '10.00', quantity: -2 },
        { price: '10.00', quantity: 1.5 },
        { price: 'abc', quantity: 1 },
        { price: '10.00', quantity: 1, discount_allocations: [{ amount: '15.00' }, null] },
      ],
      payment_gateway_names: [null, 'cash'],
    } as CommandeShopify
    const d = baseDeCagnotte(commande)
    expect(d.baseCents).toBe(0)
    expect(d.remisesCents).toBe(1000)
    expect(baseDeCagnotte({}).baseCents).toBe(0)
  })

  it('carte cadeau qui couvre plus que les produits : base nulle, jamais négative', () => {
    const commande = {
      line_items: [{ price: '10.00', quantity: 1 }],
      payment_gateway_names: ['gift_card'],
    }
    const transactions = [{ gateway: 'gift_card', kind: 'sale', status: 'success', amount: '14.90' }]
    expect(baseDeCagnotte(commande, transactions).baseCents).toBe(0)
  })
})
