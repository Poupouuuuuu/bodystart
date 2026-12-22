/**
 * Webhook orders/paid : moteur de la carte de fidélité coupé, il fait
 * exactement ce qu'il fait aujourd'hui (finalize_order_loyalty) ; actif, la
 * commande part dans traiterCommandePayee et l'ancien moteur n'est pas appelé.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  finalize: vi.fn(),
  traiter: vi.fn(),
  upsertCustomer: vi.fn(),
  ensureCode: vi.fn(),
  spendAmb: vi.fn(),
  creditAmb: vi.fn(),
  from: vi.fn(),
}))

// Interrupteur piloté par la variable, pour tester ouverte et éteinte.
vi.mock('@/lib/fidelite/ouverture', () => ({
  get CAGNOTTE_OUVERTE() {
    return process.env.FIDELITE_MOTEUR === 'actif'
  },
}))
const essai = vi.hoisted(() => vi.fn(async () => false))
const dejaEssai = vi.hoisted(() => vi.fn(async () => false))
vi.mock('@/lib/fidelite/essai', () => ({ venteDEssai: essai, commandeDEssai: dejaEssai }))
const note = vi.hoisted(() => vi.fn())
vi.mock('@/lib/fidelite/journal', async (vrai) => ({ ...(await vrai<typeof import('@/lib/fidelite/journal')>()), noterAlerte: note }))
vi.mock('@/lib/loyalty/verify-hmac', () => ({ verifyShopifyHmac: () => true }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({ getLoyaltyAdminClient: () => ({ from: m.from }) }))
vi.mock('@/lib/loyalty/finalize', () => ({ finalizeOrderLoyalty: m.finalize }))
vi.mock('@/lib/loyalty/upsert-customer', () => ({ upsertLoyaltyCustomer: m.upsertCustomer }))
vi.mock('@/lib/loyalty/referral-shopify', () => ({ ensureReferralCodeShopify: m.ensureCode }))
vi.mock('@/lib/loyalty/ambassador-redemption', () => ({ spendAmbassadorCagnotte: m.spendAmb }))
vi.mock('@/lib/loyalty/ambassador', () => ({
  creditAmbassadorCommission: m.creditAmb,
  computeAmbassadorEligibleCents: vi.fn(),
  isAmbassadorSelfMatch: () => false,
  EXCLUDED_AMBASSADOR_PRODUCT_TAGS: [],
}))
vi.mock('@/lib/loyalty/ambassador-order', () => ({
  parseAmbassadorOrderLines: vi.fn(),
  isFirstPaidOrderForEmail: vi.fn(),
  resolveExcludedProductIds: vi.fn(),
}))
vi.mock('@/lib/fidelite/commande-payee', () => ({ traiterCommandePayee: m.traiter }))

import { POST } from './route'

type Appel = { table: string; methode: string; args: unknown[] }
let appels: Appel[] = []
let connu = true

/** Base factice : client trouvé par téléphone, parrain BS-AB2CD connu, aucun ambassadeur ni réservation. */
function installerBase() {
  appels = []
  m.from.mockImplementation((table: string) => {
    const filtres: Appel[] = []
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const q: any = {}
    for (const meth of ['select', 'eq', 'in', 'maybeSingle', 'upsert', 'update']) {
      q[meth] = vi.fn((...args: unknown[]) => {
        const a = { table, methode: meth, args }
        appels.push(a)
        filtres.push(a)
        return q
      })
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    q.then = (res: any, rej: any) => {
      let data: unknown = null
      if (table === 'loyalty_customers') {
        data = filtres.some((f) => f.methode === 'in') ? [{ id: 'p1', referral_code: 'BS-AB2CD' }] : connu ? { id: 'c1' } : null
      }
      if (table === 'ambassadors' || table === 'loyalty_redemptions') data = []
      return Promise.resolve({ data, error: null }).then(res, rej)
    }
    return q
  })
}

const COMMANDE = {
  id: 6123456789,
  source_name: 'web',
  email: 'client@example.com',
  customer: { id: 777, phone: '+33612345678', first_name: 'Léa' },
  subtotal_price: '40.00',
  line_items: [{ price: '50.00', quantity: 1, discount_allocations: [{ amount: '10.00' }] }],
  discount_codes: [{ code: 'BS-AB2CD', amount: '10.00', type: 'fixed_amount' }],
}

const RESULTAT_FINALIZE = { idempotentSkip: false, earnedCents: 0, newBalanceCents: 0 }

const appeler = (corps: unknown) =>
  POST(
    new Request('http://x/api/loyalty/shopify-webhook', {
      method: 'POST',
      headers: { 'x-shopify-hmac-sha256': 'ok', 'content-type': 'application/json' },
      body: JSON.stringify(corps),
    })
  )

beforeEach(() => {
  vi.stubEnv('SHOPIFY_WEBHOOK_SECRET', 'secret')
  vi.stubEnv('VERCEL_ENV', 'production')
  vi.stubEnv('FIDELITE_MOTEUR', '')
  for (const f of Object.values(m)) f.mockReset()
  m.finalize.mockResolvedValue(RESULTAT_FINALIZE)
  m.spendAmb.mockResolvedValue({ spent: false, reason: 'no_redemption' })
  m.traiter.mockResolvedValue({ issue: 'credite', orderRef: '6123456789', canal: 'online', customerId: 'c1', baseCents: 4000, gainCents: 120 })
  connu = true
  installerBase()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.unstubAllEnvs())

describe('POST /api/loyalty/shopify-webhook, moteur de la carte coupé', () => {
  it('comportement d’aujourd’hui : finalize_order_loyalty avec le code parrain, rien du nouveau moteur', async () => {
    const res = await appeler(COMMANDE)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      ok: true,
      result: RESULTAT_FINALIZE,
      diagnostics: expect.any(Array),
      ambassador: { ambassador: 'no_match' },
      ambassador_spend: { spend: 'no_match' },
    })
    expect(m.finalize).toHaveBeenCalledTimes(1)
    expect(m.finalize.mock.calls[0][1]).toEqual({
      customerId: 'c1',
      orderRef: '6123456789',
      paidItemsCents: 4000,
      spentLoyaltyCents: 0,
      referredByCodeUsed: 'BS-AB2CD',
      channel: 'online',
      staffUserId: null,
    })
    expect(m.traiter).not.toHaveBeenCalled()
    expect(appels.some((a) => a.table === 'loyalty_order_outcomes')).toBe(false)
  })

  it('acheteur inconnu : personne n’est inscrit ni ne reçoit de code sans l’avoir demandé', async () => {
    connu = false
    const res = await appeler({ ...COMMANDE, discount_codes: [{ code: 'BIENVENUE5', amount: '5.00' }] })
    expect(await res.json()).toMatchObject({ ok: true, skip_reason: 'not_a_member' })
    expect(m.upsertCustomer).not.toHaveBeenCalled()
    expect(m.ensureCode).not.toHaveBeenCalled()
    expect(m.finalize).not.toHaveBeenCalled()
  })

  it('acheteur inconnu avec un code BS- : inscrit, pour que son parrain soit payé', async () => {
    connu = false
    m.upsertCustomer.mockResolvedValue({ id: 'c9', referralCode: 'BS-ZZZZZ', email: null })
    await appeler(COMMANDE)
    expect(m.upsertCustomer).toHaveBeenCalledTimes(1)
    expect(m.finalize.mock.calls[0][1]).toMatchObject({ customerId: 'c9', referredByCodeUsed: 'BS-AB2CD' })
  })

  it('commande sans téléphone : même saut qu’aujourd’hui', async () => {
    const res = await appeler({ ...COMMANDE, customer: null, discount_codes: [] })
    expect(await res.json()).toEqual({
      ok: true,
      skip_reason: 'no_phone_on_order',
      shopify_order_id: '6123456789',
      ambassador: { ambassador: 'no_codes' },
      ambassador_spend: { spend: 'no_codes' },
    })
    expect(appels.filter((a) => a.methode === 'upsert').map((a) => a.table)).toEqual(['loyalty_processed_orders'])
    expect(m.finalize).not.toHaveBeenCalled()
    expect(m.traiter).not.toHaveBeenCalled()
  })

  it('FIDELITE_MOTEUR=actif sur un aperçu : toujours l’ancien moteur', async () => {
    vi.stubEnv('FIDELITE_MOTEUR', 'actif')
    vi.stubEnv('VERCEL_ENV', 'preview')
    await appeler(COMMANDE)
    expect(m.finalize).toHaveBeenCalledTimes(1)
    expect(m.traiter).not.toHaveBeenCalled()
  })
})

describe('POST /api/loyalty/shopify-webhook, moteur de la carte actif (production)', () => {
  beforeEach(() => vi.stubEnv('FIDELITE_MOTEUR', 'actif'))

  it('la commande part dans le nouveau moteur, l’ancien n’est pas appelé', async () => {
    const res = await appeler(COMMANDE)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      ok: true,
      moteur: { issue: 'credite', orderRef: '6123456789', canal: 'online', customerId: 'c1', baseCents: 4000, gainCents: 120 },
      ambassador: { ambassador: 'no_match' },
      ambassador_spend: { spend: 'no_match' },
    })
    expect(m.traiter).toHaveBeenCalledWith(expect.anything(), COMMANDE, undefined, false)
    expect(m.finalize).not.toHaveBeenCalled()
    expect(m.upsertCustomer).not.toHaveBeenCalled()
  })

  it('erreur du moteur : 500 pour que Shopify réessaie', async () => {
    m.traiter.mockRejectedValue(new Error('connexion perdue'))
    const res = await appeler(COMMANDE)
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'moteur_failed', detail: 'connexion perdue' })
  })
})

describe('essai en caisse, cagnotte fermée', () => {
  it('vente de la fiche d’essai : nouveau moteur sans reprise des membres, l’ancien n’est pas appelé', async () => {
    essai.mockResolvedValueOnce(true)
    expect((await appeler(COMMANDE)).status).toBe(200)
    expect(m.traiter).toHaveBeenCalledWith(expect.anything(), COMMANDE, undefined, true)
    expect(m.finalize).not.toHaveBeenCalled()
  })

  it('vente déjà traitée par l’essai, renvoyée alors que l’étiquette n’est plus lisible : jamais l’ancien moteur en plus', async () => {
    dejaEssai.mockResolvedValueOnce(true)
    await appeler(COMMANDE)
    expect(m.traiter).toHaveBeenCalledWith(expect.anything(), COMMANDE, undefined, true)
    expect(m.finalize).not.toHaveBeenCalled()
  })

  it('toute autre vente : ancien moteur', async () => {
    await appeler(COMMANDE)
    expect(m.traiter).not.toHaveBeenCalled()
    expect(m.finalize).toHaveBeenCalled()
  })
})
