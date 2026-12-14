import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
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
    return { data: null, error: { message: 'inconnue' } }
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.unstubAllEnvs())

describe('GET /api/fidelite/quotidien', () => {
  it('sans le secret du cron : 401, rien en base', async () => {
    expect((await call()).status).toBe(401)
    expect((await call('Bearer mauvais')).status).toBe(401)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('moteur pas encore activé, ou aperçu : ne fait rien', async () => {
    vi.stubEnv('FIDELITE_MOTEUR', '')
    expect(await (await call(`Bearer ${SECRET}`)).json()).toEqual({ ok: true, actif: false })
    vi.stubEnv('FIDELITE_MOTEUR', 'actif')
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(await (await call(`Bearer ${SECRET}`)).json()).toEqual({ ok: true, actif: false })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('production, moteur actif : expiration puis anonymisation à 3 ans', async () => {
    const res = await call(`Bearer ${SECRET}`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      ok: true,
      actif: true,
      expiration: { clients: 2, expireCents: 750 },
      anonymisation: { clients: 1 },
    })
    expect(rpc).toHaveBeenNthCalledWith(1, 'fidelite_expirer', {})
    expect(rpc).toHaveBeenNthCalledWith(2, 'fidelite_anonymiser', { p_years: 3, p_limit: 500 })
  })

  it('erreur de base : 500 (Vercel la journalise)', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } })
    expect((await call(`Bearer ${SECRET}`)).status).toBe(500)
  })
})
