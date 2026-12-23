import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
// Interrupteur piloté par la variable, pour tester ouverte et éteinte.
vi.mock('@/lib/fidelite/ouverture', () => ({
  get CAGNOTTE_OUVERTE() {
    return process.env.FIDELITE_MOTEUR === 'actif'
  },
}))
const etiquettes = vi.hoisted(() => vi.fn())
vi.mock('@/lib/fidelite/bons', () => ({ synchroniserBons: etiquettes, acheteursRecents: async () => ['c1'], synchroniserDiamant: async (_: unknown, ids: string[]) => ids.length }))
const anciens = vi.hoisted(() => vi.fn())
vi.mock('@/lib/fidelite/fiches', () => ({ relierAnciens: anciens }))
vi.mock('@/lib/fidelite/anciennes-alertes', () => ({ retirerAnciennesAlertes: vi.fn(async () => 0) }))
vi.mock('@/lib/fidelite/journal', () => ({ noterAlerte: vi.fn() }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({ getLoyaltyAdminClient: () => ({ rpc }) }))

import { GET } from './route'

const SECRET = 'un-secret-de-test-assez-long-0123456789'
const call = (auth?: string) =>
  GET(new Request('http://x/api/fidelite/quotidien', { headers: auth ? { authorization: auth } : {} }))

beforeEach(() => {
  vi.stubEnv('CRON_SECRET', SECRET)
  vi.stubEnv('VERCEL_ENV', 'production')
  vi.stubEnv('FIDELITE_MOTEUR', 'actif')
  rpc.mockReset().mockImplementation(async (fonction: string) => {
    if (fonction === 'fidelite_expirer') return { data: { customers: 2, expired_cents: 750 }, error: null }
    if (fonction === 'fidelite_anonymiser') return { data: { customers: 1 }, error: null }
    if (fonction === 'fidelite_bons_en_retard') return { data: [{ id: 'c1' }], error: null }
    return { data: {}, error: null }
  })
  etiquettes.mockReset().mockResolvedValue(1)
  anciens.mockReset().mockResolvedValue({ vus: 3, relies: 1, fini: true })
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-02T23:15:00Z') })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('GET /api/fidelite/quotidien', () => {
  it('sans le secret du cron : 401, rien en base', async () => {
    expect((await call()).status).toBe(401)
    expect((await call('Bearer mauvais')).status).toBe(401)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('cagnotte fermée : relie seulement les anciens membres à leur fiche ; aperçu : rien', async () => {
    vi.stubEnv('FIDELITE_MOTEUR', '')
    expect(await (await call(`Bearer ${SECRET}`)).json()).toEqual({ ok: true, actif: false, anciens: { vus: 3, relies: 1, fini: true } })
    anciens.mockClear()
    vi.stubEnv('FIDELITE_MOTEUR', 'actif')
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(await (await call(`Bearer ${SECRET}`)).json()).toEqual({ ok: true, actif: false })
    expect(anciens).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('production, moteur actif : expiration puis anonymisation à 3 ans', async () => {
    const res = await call(`Bearer ${SECRET}`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      ok: true,
      actif: true,
      releve: false,
      expiration: { clients: 2, expireCents: 750 },
      anonymisation: { clients: 1 },
      etiquettes: 1,
      diamant: 1,
      anciens: { vus: 3, relies: 1, fini: true },
    })
    expect(etiquettes).toHaveBeenCalledWith(expect.anything(), ['c1'])
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(['fidelite_ouvrir', 'fidelite_expirer', 'fidelite_anonymiser', 'fidelite_bons_en_retard'])
    expect(rpc).toHaveBeenCalledWith('fidelite_anonymiser', { p_years: 3, p_limit: 500 })
  })

  it.each([
    ['nuit du dimanche au lundi', '2027-03-07T23:15:00Z'],
    ['nuit du 31/12 au 1er janvier', '2027-12-31T23:15:00Z'],
  ])('%s : relevé gardé avant l’expiration', async (_, quand) => {
    vi.setSystemTime(new Date(quand))
    expect((await (await call(`Bearer ${SECRET}`)).json()).releve).toBe(true)
    const appels = rpc.mock.calls.map((c) => c[0])
    expect(appels.indexOf('fidelite_enregistrer_releve')).toBeLessThan(appels.indexOf('fidelite_expirer'))
  })

  it('erreur de base : 500 (Vercel la journalise)', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } })
    expect((await call(`Bearer ${SECRET}`)).status).toBe(500)
  })
})
