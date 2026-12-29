import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ shopify: vi.fn(), crediter: vi.fn(), cagnotte: vi.fn(), fiche: vi.fn(), creer: vi.fn(), relie: vi.fn(), suivi: [] as object[] }))
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: m.shopify }))
vi.mock('./commande-payee', () => ({ traiterCommandePayee: m.crediter }))
vi.mock('./fiches', () => ({ cagnotteParTelephone: m.cagnotte, ficheParTelephone: m.fiche }))
vi.mock('@/lib/loyalty/upsert-customer', () => ({ createLoyaltyCustomer: m.creer }))
import { ajouterAchat } from './caisse'

const MAINTENANT = new Date('2026-12-28T14:30:00Z')
const euros = (amount: string) => ({ shopMoney: { amount } })
const vente = (id: number, o: object = {}) => ({
  id: `gid://shopify/Order/${id}`, name: `#${id}`, sourceName: 'pos', processedAt: '2026-12-28T14:25:00Z', cancelledAt: null, test: false,
  displayFinancialStatus: 'PAID', discountCodes: ['Réduction'], customer: null, totalPriceSet: euros('33.21'), ...o,
})
let ventes: object[] = []
let coupee: string | null = null
const client = {
  from: (table: string) =>
    table === 'loyalty_order_outcomes'
      ? { select: () => ({ in: async () => ({ data: m.suivi, error: null }) }) }
      : { update: (o: object) => ({ eq: () => ({ is: async () => (m.relie(o), { error: null }) }) }) },
} as unknown as SupabaseClient
const ajouter = (o: object = {}, permis = true, pauses: number[] = []) => ajouterAchat(client, { prenom: 'Ana', e164: '+33639980001', cents: 3321, ...o }, { permis, maintenant: MAINTENANT, pauses })
const credite = { issue: 'credite', orderRef: '1', gainCents: 99, bonusCents: 300 }
const creations = () => m.shopify.mock.calls.filter(([q]) => String(q).includes('customerCreate'))

beforeEach(() => {
  for (const f of [m.shopify, m.crediter, m.cagnotte, m.fiche, m.creer, m.relie]) f.mockReset()
  m.suivi = []
  coupee = null
  ventes = [vente(1)]
  m.cagnotte.mockResolvedValue(null)
  m.fiche.mockResolvedValue(null)
  m.creer.mockResolvedValue({ id: 'neuf' })
  m.crediter.mockResolvedValue(credite)
  m.shopify.mockImplementation(async (q: string) => {
    if (q.includes('VentesCaisse')) return { shop: { metafield: coupee && { value: coupee } }, orders: { nodes: ventes } }
    if (q.includes('customerCreate')) return { customerCreate: { customer: { id: 'gid://shopify/Customer/7' }, userErrors: [] } }
    return {
      order: {
        subtotalPriceSet: euros('33.21'), paymentGatewayNames: ['Carte bancaire (TPE)'],
        lineItems: { nodes: [{ quantity: 1, isGiftCard: false, originalUnitPriceSet: euros('36.9'), discountAllocations: [{ allocatedAmountSet: euros('3.69') }] }] },
      },
    }
  })
})

describe('ajouter un achat payé au comptoir', () => {
  it('numéro inconnu : fiche et cagnotte créées, vente créditée au format de la caisse', async () => {
    expect(await ajouter()).toEqual({ issue: 'ajoute', commande: '1', numero: '#1', gainCents: 99, bonusCents: 300, ventesPossibles: 1, ouverte: 'neuf' })
    // Ni e-mail, ni accord publicitaire.
    expect(creations()[0][1]).toEqual({ input: { firstName: 'Ana', phone: '+33639980001' } })
    expect(m.creer).toHaveBeenCalledWith(client, { phone: '+33639980001', firstName: 'Ana', shopifyCustomerId: 'gid://shopify/Customer/7', source: 'in_store' })
    expect(m.crediter).toHaveBeenCalledWith(
      client,
      {
        id: '1', source_name: 'pos', processed_at: '2026-12-28T14:25:00Z', subtotal_price: '33.21', payment_gateway_names: ['Carte bancaire (TPE)'],
        discount_codes: [{ code: 'Réduction' }], customer: null, line_items: [{ quantity: 1, gift_card: false, price: '36.9', discount_allocations: [{ amount: '3.69' }] }],
      },
      undefined, false, true, 'neuf'
    )
  })

  it('membre connu : ni fiche ni nom touchés ; ancien membre sans fiche Shopify : relié', async () => {
    m.cagnotte.mockResolvedValue({ id: 'c', shopify_customer_id: null, shopify_caisse_id: 'gid://shopify/Customer/3' })
    expect(await ajouter()).toMatchObject({ issue: 'ajoute', ouverte: null })
    expect(m.crediter.mock.calls[0][5]).toBe('c')
    expect([creations().length, m.creer.mock.calls.length, m.relie.mock.calls.length]).toEqual([0, 0, 0])
    m.cagnotte.mockResolvedValue({ id: 'c', shopify_customer_id: null, shopify_caisse_id: null })
    expect(await ajouter()).toMatchObject({ ouverte: null })
    expect(m.relie).toHaveBeenCalledWith({ shopify_caisse_id: 'gid://shopify/Customer/7', bon_max_cents: -1 })
  })

  it('mobile déjà sur une fiche Shopify (compte du site) : cagnotte créée, mais pas ouverte par cet envoi', async () => {
    m.fiche.mockResolvedValue('gid://shopify/Customer/9')
    expect(await ajouter()).toMatchObject({ issue: 'ajoute', ouverte: null })
    // Refus de Shopify puis fiche retrouvée (double envoi) : pas neuve non plus.
    m.fiche.mockReset().mockResolvedValueOnce(null).mockResolvedValue('gid://shopify/Customer/9')
    const normal = m.shopify.getMockImplementation()!
    m.shopify.mockImplementation(async (q: string) => (q.includes('customerCreate') ? { customerCreate: { customer: null, userErrors: [{ message: 'pris' }] } } : normal(q)))
    expect(await ajouter()).toMatchObject({ issue: 'ajoute', ouverte: null })
    expect(creations()).toHaveLength(1)
  })

  it.each([
    ['autre montant', { totalPriceSet: euros('33.20') }],
    ['plus de 30 minutes', { processedAt: '2026-12-28T13:59:00Z' }],
    ['vente du site', { sourceName: 'web' }],
    ['déjà un client', { customer: { id: 'gid://shopify/Customer/9' } }],
    ['annulée', { cancelledAt: '2026-12-28T14:26:00Z' }],
    ['remboursée', { displayFinancialStatus: 'REFUNDED' }],
    ['commande de test', { test: true }],
    ['payée avec un bon', { discountCodes: ['BON5'] }],
  ])('%s : introuvable, rien n’est créé', async (_, o) => {
    ventes = [vente(1, o)]
    expect(await ajouter()).toEqual({ issue: 'introuvable' })
    expect([creations().length, m.creer.mock.calls.length, m.crediter.mock.calls.length]).toEqual([0, 0, 0])
  })

  it('déjà comptée pour un autre : introuvable ; pour ce numéro : déjà ajoutée, même limite atteinte', async () => {
    m.suivi = [{ order_ref: '1', outcome: 'credited', customer_id: 'x' }]
    expect(await ajouter()).toEqual({ issue: 'introuvable' })
    m.cagnotte.mockResolvedValue({ id: 'x', shopify_customer_id: 'gid://shopify/Customer/3', shopify_caisse_id: null })
    expect(await ajouter({}, false)).toEqual({ issue: 'deja' })
    // Numéro déjà donné en caisse : la vente a son client.
    ventes = [vente(1, { customer: { id: 'gid://shopify/Customer/3' } })]
    expect(await ajouter()).toEqual({ issue: 'deja' })
    expect(m.crediter).not.toHaveBeenCalled()
  })

  it('deux ventes au même montant : la plus récente d’abord, la suivante si elle vient d’être prise', async () => {
    ventes = [vente(1, { processedAt: '2026-12-28T14:10:00Z' }), vente(2)]
    m.suivi = [{ order_ref: '2', outcome: 'pos_no_customer', customer_id: null }]
    m.crediter.mockResolvedValueOnce({ issue: 'deja_traite' })
    expect(await ajouter()).toMatchObject({ issue: 'ajoute', ventesPossibles: 2 })
    expect(m.crediter.mock.calls.map((c) => c[1].id)).toEqual(['2', '1'])
  })

  it('client plus rapide que la caisse : la vente est attendue, puis créditée une fois', async () => {
    ventes = []
    setTimeout(() => (ventes = [vente(1)]), 15)
    expect((await ajouter({}, true, [10, 10, 10, 10])).issue).toBe('ajoute')
    expect(m.crediter).toHaveBeenCalledTimes(1)
    // Numéro donné en caisse à l'instant : la vente a son client, l'alerte arrive.
    ventes = [vente(1, { customer: { id: 'gid://shopify/Customer/3' } })]
    setTimeout(() => {
      m.suivi = [{ order_ref: '1', outcome: 'credited', customer_id: 'x' }]
      m.cagnotte.mockResolvedValue({ id: 'x', shopify_customer_id: 'gid://shopify/Customer/3', shopify_caisse_id: null })
    }, 15)
    expect(await ajouter({}, true, [10, 10, 10, 10])).toEqual({ issue: 'deja' })
    // Jamais trouvée : la recherche s'arrête.
    ventes = []
    m.shopify.mockClear()
    expect(await ajouter({}, true, [1, 1])).toEqual({ issue: 'introuvable' })
    expect(m.shopify).toHaveBeenCalledTimes(3)
  })

  it('limite atteinte, cagnotte bloquée, numéro refusé par Shopify : rien de crédité', async () => {
    expect(await ajouter({}, false)).toEqual({ issue: 'limite' })
    expect(creations()).toHaveLength(0)
    m.crediter.mockResolvedValue({ issue: 'carte_bloquee' })
    expect(await ajouter()).toEqual({ issue: 'introuvable' })
    m.crediter.mockClear()
    m.creer.mockResolvedValue(null)
    expect(await ajouter()).toEqual({ issue: 'numero_refuse' })
    expect(m.crediter).not.toHaveBeenCalled()
  })

  it('interrupteur : « oui » ferme, « non » ou vide laisse ouvert', async () => {
    coupee = 'Oui'
    expect(await ajouter()).toEqual({ issue: 'coupee' })
    coupee = 'non'
    expect((await ajouter()).issue).toBe('ajoute')
  })
})
