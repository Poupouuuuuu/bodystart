import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ session: vi.fn(), limite: vi.fn(), cagnotte: vi.fn(), shopify: vi.fn(), adherer: vi.fn(), bons: vi.fn(), diamant: vi.fn(), ecrit: vi.fn(), recentes: vi.fn(), preuve: vi.fn(), oublier: vi.fn(), erreur: null as object | null, ouverte: true }))
vi.mock('@/lib/fidelite/ouverture', () => ({
  get CAGNOTTE_OUVERTE() {
    return m.ouverte
  },
}))
vi.mock('@/lib/loyalty/session', () => ({ resolveLoyaltyForSession: m.session }))
vi.mock('@/lib/loyalty/limite-numero', () => ({ numeroAutorise: m.limite }))
vi.mock('@/lib/fidelite/fiches', () => ({ cagnotteParTelephone: m.cagnotte }))
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: m.shopify }))
vi.mock('@/lib/fidelite/ouverture-caisse', () => ({ preuveOuverture: m.preuve, oublierOuverture: m.oublier }))
vi.mock('@/lib/fidelite/moteur', () => ({ adherer: m.adherer }))
vi.mock('@/lib/fidelite/avant-activation', () => ({ rattraperSansBloquer: m.recentes }))
vi.mock('@/lib/fidelite/bons', () => ({ synchroniserBons: m.bons, synchroniserDiamant: m.diamant }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({ getLoyaltyAdminClient: () => ({ from: () => ({ update: (o: object) => ({ eq: async () => (m.ecrit(o), { error: m.erreur }) }) }) }) }))
import { POST } from './route'

const CAISSE = 'gid://shopify/Customer/42'
const LIGNE = 'gid://shopify/Customer/9'
const vente = (o: object = {}) => ({ orders: { nodes: [{ id: 'gid://shopify/Order/85', name: '#2396', cancelledAt: null, totalPriceSet: { shopMoney: { amount: '69.9' } }, customer: { id: CAISSE }, ...o }] } })
const nee = (o: object = {}) => ({ id: 'c', phone: 'fiche:42', email: null, first_name: '', shopify_customer_id: CAISSE, shopify_caisse_id: null, ...o })
const envoyer = async (o: object = {}) => {
  const r = await POST(new NextRequest('http://x/api/loyalty/me/ticket', { method: 'POST', body: JSON.stringify({ phone: '06 39 98 00 01', ticket: '#2396', montant: '69,90 €', accord: true, ...o }) }))
  return [r.status, await r.json()]
}

beforeEach(() => {
  for (const f of [m.session, m.limite, m.cagnotte, m.shopify, m.adherer, m.bons, m.diamant, m.ecrit, m.recentes, m.preuve, m.oublier]) f.mockReset()
  m.preuve.mockResolvedValue(false)
  m.recentes.mockResolvedValue(0)
  Object.assign(m, { erreur: null, ouverte: true })
  m.session.mockResolvedValue({ state: 'not_enrolled', shopify: { id: LIGNE, email: 'a@exemple.fr', firstName: 'Ana' } })
  m.limite.mockResolvedValue(true)
  m.cagnotte.mockResolvedValue(nee())
  m.shopify.mockResolvedValue(vente())
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('retrouver sa cagnotte avec un ticket', () => {
  it('ticket et montant justes : les deux fiches comptent, les bons s’ouvrent sur les deux', async () => {
    m.recentes.mockResolvedValue(2)
    expect(await envoyer()).toEqual([200, { ok: true, commandesAjoutees: 2 }])
    expect(m.recentes).toHaveBeenCalledWith(expect.anything(), LIGNE, 'c')
    expect(m.ecrit).toHaveBeenCalledWith({ shopify_customer_id: LIGNE, shopify_caisse_id: CAISSE, email: 'a@exemple.fr', first_name: 'Ana', phone: '+33639980001', bon_max_cents: -1 })
    expect(m.bons).toHaveBeenCalledWith(expect.anything(), ['c'])
    expect(m.adherer).toHaveBeenCalledWith(expect.anything(), 'c', 'site')
  })

  it('ancien membre connu par son numéro : relié, son numéro et son e-mail ne changent pas', async () => {
    m.cagnotte.mockResolvedValue(nee({ phone: '+33639980001', email: 'b@exemple.fr', first_name: 'Bea', shopify_customer_id: null, shopify_caisse_id: CAISSE }))
    expect((await envoyer())[0]).toBe(200)
    expect(m.ecrit).toHaveBeenCalledWith({ shopify_customer_id: LIGNE, shopify_caisse_id: CAISSE, email: 'b@exemple.fr', first_name: 'Bea', bon_max_cents: -1 })
  })

  it('montant faux, vente d’un autre, sans client, annulée ou introuvable, numéro inconnu : même refus, rien n’est écrit', async () => {
    const refus = [409, { error: 'ticket_refused' }]
    expect(await envoyer({ montant: '69,80' })).toEqual(refus)
    for (const v of [vente({ customer: { id: 'gid://shopify/Customer/77' } }), vente({ customer: null }), vente({ cancelledAt: '2026-12-22' }), vente({ name: '#23960' }), { orders: { nodes: [] } }]) {
      m.shopify.mockResolvedValue(v)
      expect(await envoyer()).toEqual(refus)
    }
    m.shopify.mockResolvedValue(vente())
    m.cagnotte.mockResolvedValue(null)
    expect(await envoyer()).toEqual(refus)
    expect(m.ecrit).not.toHaveBeenCalled()
  })

  it('vente ajoutée par /caisse, sans client dans Shopify : acceptée si c’est elle qui a ouvert cette cagnotte', async () => {
    m.shopify.mockResolvedValue(vente({ customer: null }))
    m.cagnotte.mockResolvedValue(nee({ phone: '+33639980001', first_name: 'Ana' }))
    expect((await envoyer())[0]).toBe(409)
    expect([m.preuve.mock.calls, m.ecrit.mock.calls.length]).toEqual([[['c', { vente: '85' }]], 0])
    m.preuve.mockResolvedValue(true)
    expect((await envoyer({ montant: '69,80' }))[0]).toBe(409)
    // Déjà reliée à un compte, ou avec l'e-mail d'un autre : la preuve n'est pas même lue.
    m.preuve.mockClear()
    for (const o of [{ shopify_customer_id: 'gid://shopify/Customer/5', shopify_caisse_id: CAISSE }, { email: 'b@exemple.fr' }]) {
      m.cagnotte.mockResolvedValue(nee(o))
      expect((await envoyer())[0]).toBe(409)
    }
    expect([m.preuve.mock.calls.length, m.ecrit.mock.calls.length]).toEqual([0, 0])
    m.cagnotte.mockResolvedValue(nee({ phone: '+33639980001', first_name: 'Ana' }))
    expect((await envoyer())[0]).toBe(200)
    expect(m.ecrit).toHaveBeenCalledWith({ shopify_customer_id: LIGNE, shopify_caisse_id: CAISSE, email: 'a@exemple.fr', first_name: 'Ana', bon_max_cents: -1 })
    expect(m.oublier).toHaveBeenCalledWith('c')
  })

  it('cagnotte déjà reliée à un autre compte en ligne : jamais reprise', async () => {
    m.cagnotte.mockResolvedValue(nee({ shopify_customer_id: 'gid://shopify/Customer/5', shopify_caisse_id: CAISSE }))
    expect((await envoyer())[0]).toBe(409)
    expect(m.ecrit).not.toHaveBeenCalled()
  })

  it('trop d’essais, sans accord, saisie invalide, fermée, déconnecté', async () => {
    m.limite.mockResolvedValue(false)
    expect((await envoyer())[0]).toBe(429)
    m.limite.mockResolvedValue(true)
    expect((await envoyer({ accord: false }))[0]).toBe(400)
    expect((await envoyer({ ticket: '#2396 OR name:*' }))[0]).toBe(400)
    m.session.mockResolvedValue({ state: 'logged_out' })
    expect((await envoyer())[0]).toBe(401)
    m.ouverte = false
    expect((await envoyer())[0]).toBe(404)
    expect(m.ecrit).not.toHaveBeenCalled()
  })
})
