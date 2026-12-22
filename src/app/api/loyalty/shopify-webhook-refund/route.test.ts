/**
 * Webhook des remboursements (orders/updated) : moteur de la carte coupé, la
 * route fait exactement ce qu'elle fait aujourd'hui (remboursement total
 * seulement, quatre leviers de l'ancien moteur) ; actif, les remboursements,
 * partiels compris, et l'annulation passent aussi dans traiterRetoursCommande.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  client: vi.fn(),
  traiter: vi.fn(),
  revokeReferral: vi.fn(),
  reverseSpend: vi.fn(),
  revokeAmb: vi.fn(),
  reverseAmbSpend: vi.fn(),
}))

// Interrupteur piloté par la variable, pour tester ouverte et éteinte.
vi.mock('@/lib/fidelite/ouverture', () => ({
  get CAGNOTTE_OUVERTE() {
    return process.env.FIDELITE_MOTEUR === 'actif'
  },
}))
const essai = vi.hoisted(() => vi.fn(async () => false))
const venteEssai = vi.hoisted(() => vi.fn(async () => false))
vi.mock('@/lib/fidelite/essai', () => ({ commandeDEssai: essai, venteDEssai: venteEssai }))
const rattraper = vi.hoisted(() => vi.fn(async (): Promise<unknown> => null))
vi.mock('@/lib/fidelite/commande-payee', async (vrai) => ({ ...(await vrai<typeof import('@/lib/fidelite/commande-payee')>()), rattraperCommande: rattraper }))
const note = vi.hoisted(() => vi.fn())
vi.mock('@/lib/fidelite/journal', async (vrai) => ({ ...(await vrai<typeof import('@/lib/fidelite/journal')>()), noterAlerte: note }))
vi.mock('@/lib/loyalty/verify-hmac', () => ({ verifyShopifyHmac: () => true }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({ getLoyaltyAdminClient: m.client }))
vi.mock('@/lib/loyalty/revoke', () => ({ revokeReferralReward: m.revokeReferral, reverseLoyaltySpend: m.reverseSpend }))
vi.mock('@/lib/loyalty/ambassador', () => ({ revokeAmbassadorCommission: m.revokeAmb }))
vi.mock('@/lib/loyalty/ambassador-redemption', () => ({ reverseAmbassadorSpend: m.reverseAmbSpend }))
vi.mock('@/lib/fidelite/retours-commande', () => ({ traiterRetoursCommande: m.traiter }))

import { POST } from './route'

const REMBOURSEMENT = { id: 901, created_at: '2026-12-15T10:00:00+01:00', refund_line_items: [{ line_item_id: 11, quantity: 1 }] }
const COMMANDE = {
  id: 6123456789,
  line_items: [{ id: 11, price: '30.00', quantity: 2, discount_allocations: [] }],
  refunds: [REMBOURSEMENT],
}
const PARTIEL = { ...COMMANDE, financial_status: 'partially_refunded' }
const TOTAL = { ...COMMANDE, financial_status: 'refunded' }

const LEVIERS = {
  result: { revoked: false, reason: 'no_reward' },
  ambassador: { revoked: false },
  ambassador_spend: { reversed: false },
  loyalty_spend: { reversed: false },
}
const MOTEUR = { issue: 'traite', orderRef: '6123456789', etapes: [], sansIdentifiant: 0 }
const CLIENT = { factice: true }

const appeler = (corps: unknown) =>
  POST(
    new Request('http://x/api/loyalty/shopify-webhook-refund', {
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
  m.client.mockReturnValue(CLIENT)
  m.traiter.mockResolvedValue(MOTEUR)
  m.revokeReferral.mockResolvedValue(LEVIERS.result)
  m.revokeAmb.mockResolvedValue(LEVIERS.ambassador)
  m.reverseAmbSpend.mockResolvedValue(LEVIERS.ambassador_spend)
  m.reverseSpend.mockResolvedValue(LEVIERS.loyalty_spend)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.unstubAllEnvs())

const leviers = () => [m.revokeReferral, m.revokeAmb, m.reverseAmbSpend, m.reverseSpend]

describe('POST /api/loyalty/shopify-webhook-refund, moteur de la carte coupé', () => {
  it('remboursement partiel : ignoré comme aujourd’hui, aucune lecture en base', async () => {
    const res = await appeler(PARTIEL)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      ok: true,
      skip_reason: 'not_total_refund',
      financial_status: 'partially_refunded',
      order_ref: '6123456789',
    })
    expect(m.client).not.toHaveBeenCalled()
    expect(m.traiter).not.toHaveBeenCalled()
    for (const f of leviers()) expect(f).not.toHaveBeenCalled()
  })

  it('remboursement total : les quatre leviers de l’ancien moteur, rien du nouveau', async () => {
    const res = await appeler(TOTAL)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, ...LEVIERS })
    for (const f of leviers()) expect(f).toHaveBeenCalledWith(CLIENT, '6123456789')
    expect(m.traiter).not.toHaveBeenCalled()
  })

  it('FIDELITE_MOTEUR=actif sur un aperçu : toujours l’ancien comportement', async () => {
    vi.stubEnv('FIDELITE_MOTEUR', 'actif')
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(await (await appeler(PARTIEL)).json()).toEqual({
      ok: true,
      skip_reason: 'not_total_refund',
      financial_status: 'partially_refunded',
      order_ref: '6123456789',
    })
    expect(await (await appeler(TOTAL)).json()).toEqual({ ok: true, ...LEVIERS })
    expect(m.traiter).not.toHaveBeenCalled()
  })
})

describe('POST /api/loyalty/shopify-webhook-refund, moteur de la carte actif (production)', () => {
  beforeEach(() => vi.stubEnv('FIDELITE_MOTEUR', 'actif'))

  it('remboursement partiel : traité par le nouveau moteur, pas par les leviers', async () => {
    const res = await appeler(PARTIEL)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      ok: true,
      skip_reason: 'not_total_refund',
      financial_status: 'partially_refunded',
      order_ref: '6123456789',
      moteur: MOTEUR,
    })
    expect(m.traiter).toHaveBeenCalledWith(CLIENT, PARTIEL)
    for (const f of leviers()) expect(f).not.toHaveBeenCalled()
  })

  it('remboursement total : le nouveau moteur, et les ambassadeurs comme avant', async () => {
    const res = await appeler(TOTAL)
    expect(await res.json()).toEqual({ ok: true, ...LEVIERS, result: null, loyalty_spend: null, moteur: MOTEUR })
    expect(m.traiter).toHaveBeenCalledWith(CLIENT, TOTAL)
    // Sinon la commission et le bon seraient repris deux fois.
    expect(m.revokeReferral).not.toHaveBeenCalled()
    expect(m.reverseSpend).not.toHaveBeenCalled()
    expect(m.revokeAmb).toHaveBeenCalledWith(CLIENT, '6123456789')
    expect(m.reverseAmbSpend).toHaveBeenCalledWith(CLIENT, '6123456789')
  })

  it('commande d’avant l’ouverture, inconnue du nouveau moteur : l’ancien fait tout', async () => {
    m.traiter.mockResolvedValue({ ...MOTEUR, issue: 'commande_inconnue', etapes: [] })
    await appeler(TOTAL)
    for (const f of leviers()) expect(f).toHaveBeenCalledWith(CLIENT, '6123456789')
  })

  it('erreur du moteur : 500 pour que Shopify réessaie, leviers pas encore appelés', async () => {
    m.traiter.mockRejectedValue(new Error('connexion perdue'))
    const res = await appeler(TOTAL)
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'moteur_failed', detail: 'connexion perdue' })
    for (const f of leviers()) expect(f).not.toHaveBeenCalled()
  })
})

describe('essai en caisse, cagnotte fermée', () => {
  it('remboursement d’une commande d’essai : nouveau moteur ; toute autre : l’ancien', async () => {
    essai.mockResolvedValueOnce(true)
    await appeler(PARTIEL)
    expect(m.traiter).toHaveBeenCalledTimes(1)
    await appeler(TOTAL)
    expect(m.traiter).toHaveBeenCalledTimes(1)
    for (const f of leviers()) expect(f).toHaveBeenCalled()
  })
})

describe('client associé après la vente', () => {
  const RECENTE = { ...COMMANDE, financial_status: 'paid', processed_at: new Date(Date.now() - 36e5).toISOString(), customer: { id: 42 } }

  it('fermée : la fiche d’essai seulement ; ouverte : toutes', async () => {
    rattraper.mockClear()
    await appeler(RECENTE)
    expect(rattraper).not.toHaveBeenCalled()
    venteEssai.mockResolvedValueOnce(true)
    await appeler(RECENTE)
    expect(rattraper).toHaveBeenLastCalledWith(CLIENT, RECENTE, true)
    vi.stubEnv('FIDELITE_MOTEUR', 'actif')
    await appeler(RECENTE)
    expect(rattraper).toHaveBeenLastCalledWith(CLIENT, RECENTE, false)
  })

  it('journal : présence du client et du numéro, jamais leur valeur', async () => {
    note.mockClear()
    await appeler({ ...RECENTE, customer: { id: 42, phone: '+33700000009', email: 'a@exemple.fr' } })
    expect(note).toHaveBeenCalledWith('maj', { commande: '6123456789', client: true, telephone: true, essai: false, resultat: 'ancien moteur' })
    expect(JSON.stringify(note.mock.calls)).not.toMatch(/700000009|exemple/)
  })
})
