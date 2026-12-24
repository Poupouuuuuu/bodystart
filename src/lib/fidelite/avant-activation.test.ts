import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ shopify: vi.fn(), crediter: vi.fn(), retours: vi.fn(), noter: vi.fn(), filtres: [] as unknown[][] }))
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: m.shopify }))
vi.mock('./commande-payee', () => ({ RATTRAPAGE_JOURS: 30, traiterCommandePayee: m.crediter }))
vi.mock('./retours-commande', () => ({ traiterRetoursCommande: m.retours }))
vi.mock('./journal', () => ({ noterAlerte: m.noter, texteErreur: () => 'erreur' }))
import { rattraperAvantActivation, rattraperSansBloquer } from './avant-activation'

const COMPTE = 'gid://shopify/Customer/42'
const MAINTENANT = new Date('2027-01-10T12:00:00Z')
const euros = (amount: string) => ({ shopMoney: { amount } })
const commande = (id: number, o: object = {}) => ({
  id: `gid://shopify/Order/${id}`, sourceName: '371706396673', processedAt: '2027-01-05T10:00:00Z', cancelledAt: null, test: false,
  displayFinancialStatus: 'PAID', customer: { id: COMPTE }, ...o,
})
let commandes: object[] = []
let inconnues: string[] = []
let remboursements: object[] = []
const client = {
  from: () => {
    const q = { select: () => q, eq: (...a: unknown[]) => (m.filtres.push(a), q), in: async (_: string, refs: string[]) => ({ data: refs.filter((r) => inconnues.includes(r)).map((order_ref) => ({ order_ref })), error: null }) }
    return q
  },
} as unknown as SupabaseClient
const rattraper = () => rattraperAvantActivation(client, COMPTE, 'membre', MAINTENANT)

beforeEach(() => {
  for (const f of [m.shopify, m.crediter, m.retours, m.noter]) f.mockReset()
  m.filtres = []
  commandes = [commande(1)]
  inconnues = ['1', '2', '3']
  remboursements = []
  m.crediter.mockImplementation(async (_: unknown, c: { id: string }) => ({ issue: 'credite', orderRef: c.id }))
  m.shopify.mockImplementation(async (q: string) =>
    q.includes('CommandesDuCompte')
      ? { orders: { nodes: commandes } }
      : {
          order: {
            subtotalPriceSet: euros('108.7'), paymentGatewayNames: ['shopify_payments'], discountCodes: ['BIENVENUE5'],
            lineItems: { nodes: [{ id: 'gid://shopify/LineItem/7', quantity: 1, isGiftCard: false, originalUnitPriceSet: euros('113.7'), discountAllocations: [{ allocatedAmountSet: euros('5.0') }] }] },
            refunds: remboursements,
          },
        }
  )
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('commandes du site payées avant l’activation', () => {
  it('créditée à ce membre, au format du moteur, sans parrainage', async () => {
    expect(await rattraper()).toBe(1)
    expect(m.shopify.mock.calls[0][1]).toEqual({ q: "customer_id:42 created_at:>='2026-12-11T12:00:00.000Z'" })
    // Jamais une vente en caisse, jamais une commande déjà créditée.
    expect(m.filtres).toEqual([['outcome', 'unknown_customer'], ['channel', 'online']])
    const [, c, , essai, remplacer, membre, sansParrainage] = m.crediter.mock.calls[0]
    expect([essai, remplacer, membre, sansParrainage]).toEqual([false, true, 'membre', true])
    expect(c).toMatchObject({
      id: '1', source_name: '371706396673', processed_at: '2027-01-05T10:00:00Z', subtotal_price: '108.7', discount_codes: [{ code: 'BIENVENUE5' }],
      line_items: [{ id: '7', quantity: 1, gift_card: false, price: '113.7', discount_allocations: [{ amount: '5.0' }] }],
    })
  })

  it.each([
    ['d’un autre compte', { customer: { id: 'gid://shopify/Customer/43' } }],
    ['sans client', { customer: null }],
    ['en caisse', { sourceName: 'pos' }],
    ['annulée', { cancelledAt: '2027-01-06T10:00:00Z' }],
    ['remboursée', { displayFinancialStatus: 'REFUNDED' }],
    ['non payée', { displayFinancialStatus: 'PENDING' }],
    ['de test', { test: true }],
    ['de plus de 30 jours', { processedAt: '2026-12-10T10:00:00Z' }],
  ])('commande %s : jamais ajoutée', async (_, o) => {
    commandes = [commande(1, o)]
    expect(await rattraper()).toBe(0)
    expect(m.crediter).not.toHaveBeenCalled()
  })

  it('jamais vue par le moteur (avant l’ouverture) ou déjà créditée : ignorée', async () => {
    inconnues = []
    expect(await rattraper()).toBe(0)
    expect(m.crediter).not.toHaveBeenCalled()
  })

  it('plusieurs : de la plus ancienne à la plus récente, le niveau en dépend', async () => {
    commandes = [commande(3, { processedAt: '2027-01-08T10:00:00Z' }), commande(1), commande(2, { processedAt: '2027-01-02T10:00:00Z' })]
    expect(await rattraper()).toBe(3)
    expect(m.crediter.mock.calls.map((c) => c[1].id)).toEqual(['2', '1', '3'])
    expect(m.noter.mock.calls).toEqual([['maj', { commande: '2 1 3', resultat: 'à l’activation : credite, credite, credite' }]])
  })

  it('remboursée en partie : le retour est repris, avec la même référence que l’alerte Shopify', async () => {
    commandes = [commande(1, { displayFinancialStatus: 'PARTIALLY_REFUNDED' })]
    remboursements = [{ id: 'gid://shopify/Refund/9', createdAt: '2027-01-06T10:00:00Z', refundLineItems: { nodes: [{ quantity: 1, lineItem: { id: 'gid://shopify/LineItem/7' } }] } }]
    await rattraper()
    expect(m.retours.mock.calls[0][1].refunds).toEqual([{ id: '9', created_at: '2027-01-06T10:00:00Z', refund_line_items: [{ line_item_id: '7', quantity: 1 }] }])
  })

  it('cagnotte bloquée : ni comptée, ni retour', async () => {
    m.crediter.mockResolvedValue({ issue: 'carte_bloquee', orderRef: '1' })
    expect(await rattraper()).toBe(0)
    expect(m.retours).not.toHaveBeenCalled()
  })

  it('Shopify en panne : noté sans donnée personnelle, l’activation continue', async () => {
    m.shopify.mockRejectedValue(new Error('panne'))
    expect(await rattraperSansBloquer(client, COMPTE, 'membre')).toBe(0)
    expect(m.noter).toHaveBeenCalledWith('maj', { resultat: 'à l’activation, erreur' })
  })
})
