import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ creer: vi.fn(), adherer: vi.fn(), codeBs: vi.fn(), telephone: vi.fn(), parrain: vi.fn(), fiche: vi.fn(), dejaLa: vi.fn(), permis: vi.fn(), recentes: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
vi.mock('@/lib/fidelite/ouverture', () => ({ CAGNOTTE_OUVERTE: true }))
vi.mock('@/lib/fidelite/moteur', () => ({ adherer: m.adherer }))
vi.mock('@/lib/fidelite/avant-activation', () => ({ rattraperSansBloquer: m.recentes }))
vi.mock('@/lib/fidelite/bons', () => ({ ecrireTelephone: m.telephone }))
vi.mock('@/lib/fidelite/fiches', () => ({ ficheParTelephone: m.fiche, cagnotteDeLaFiche: m.dejaLa }))
vi.mock('@/lib/loyalty/session', () => ({
  resolveLoyaltyForSession: async () => ({ state: 'not_enrolled', shopify: { id: 'gid://shopify/Customer/9', email: 'a@exemple.fr', firstName: 'Ana' } }),
}))
vi.mock('@/lib/loyalty/limite-numero', () => ({ numeroAutorise: async () => true }))
vi.mock('@/lib/loyalty/upsert-customer', () => ({ createLoyaltyCustomer: m.creer }))
vi.mock('@/lib/loyalty/referral-shopify', () => ({ ensureReferralCodeShopify: m.codeBs }))
vi.mock('@/lib/partenaires/programme', () => ({ parrainPermis: m.permis }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({
  getLoyaltyAdminClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: m.parrain }) }) }) }),
}))
import { POST } from './route'

const envoyer = (o: object = {}) =>
  POST(new NextRequest('http://x/api/loyalty/me/enroll', { method: 'POST', body: JSON.stringify({ phone: '0612345678', accord: true, ...o }) }))

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset()
  m.creer.mockResolvedValue({ id: 'c', email: null, referralCode: 'BS-ABCDE', loyaltyBalanceCents: 0 })
  m.parrain.mockResolvedValue({ data: null })
  m.recentes.mockResolvedValue(0)
  m.permis.mockImplementation(async (_: unknown, code: string | null) => code)
})

describe('activation, cagnotte ouverte', () => {
  it('sans accord : refusée par le serveur, rien n’est créé', async () => {
    const res = await envoyer({ accord: undefined })
    expect([res.status, await res.json()]).toEqual([400, { error: 'accord' }])
    expect(m.creer).not.toHaveBeenCalled()
  })

  it('accord daté, numéro écrit sur la fiche Shopify, plus de remise BS- créée', async () => {
    expect((await envoyer()).status).toBe(200)
    expect(m.adherer).toHaveBeenCalledWith(expect.anything(), 'c', 'site')
    expect(m.telephone).toHaveBeenCalledWith('gid://shopify/Customer/9', '+33612345678')
    expect(m.codeBs).not.toHaveBeenCalled()
  })

  it('commandes récentes du compte ajoutées, après l’accord ; aucune si l’activation est refusée', async () => {
    m.recentes.mockResolvedValue(1)
    expect(await (await envoyer()).json()).toMatchObject({ ok: true, commandesAjoutees: 1 })
    expect(m.recentes).toHaveBeenCalledWith(expect.anything(), 'gid://shopify/Customer/9', 'c')
    expect(m.adherer.mock.invocationCallOrder[0]).toBeLessThan(m.recentes.mock.invocationCallOrder[0])
    m.recentes.mockClear()
    m.creer.mockResolvedValue(null)
    expect((await envoyer()).status).toBe(409)
    expect(m.recentes).not.toHaveBeenCalled()
  })

  it('numéro d’une cagnotte née en caisse : refusé, rien n’est créé ; sa propre fiche ou une fiche sans cagnotte : accepté', async () => {
    m.fiche.mockResolvedValue('gid://shopify/Customer/42')
    m.dejaLa.mockResolvedValue({ id: 'autre' })
    const res = await envoyer()
    expect([res.status, await res.json()]).toEqual([409, { error: 'phone_refused' }])
    expect(m.creer).not.toHaveBeenCalled()
    m.dejaLa.mockResolvedValue(null)
    expect((await envoyer()).status).toBe(200)
    m.fiche.mockResolvedValue('gid://shopify/Customer/9')
    m.dejaLa.mockResolvedValue({ id: 'autre' })
    expect((await envoyer()).status).toBe(200)
  })

  it('code tapé inconnu : on le dit ; code d’un vieux lien : ignoré sans bloquer', async () => {
    expect(await (await envoyer({ referredByCode: 'BS-ZZZZZ', codeSaisi: true })).json()).toEqual({ error: 'code_parrain' })
    expect(await (await envoyer({ referredByCode: 'nimporte', codeSaisi: true })).json()).toEqual({ error: 'code_parrain' })
    expect((await envoyer({ referredByCode: 'BS-ZZZZZ' })).status).toBe(200)
    m.parrain.mockResolvedValue({ data: { id: 'p' } })
    expect((await envoyer({ referredByCode: 'BS-ABCDE', codeSaisi: true })).status).toBe(200)
    expect(m.creer).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ referredByCode: 'BS-ABCDE' }))
  })
})
