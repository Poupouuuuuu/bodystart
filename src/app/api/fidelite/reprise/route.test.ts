import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ actif: false, bons: vi.fn(), page: vi.fn() }))
vi.mock('@/lib/fidelite/moteur', () => ({ moteurActif: () => m.actif }))
vi.mock('@/lib/fidelite/reprise', () => ({ reprendreBons: m.bons, pageCodesBs: m.page }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({ getLoyaltyAdminClient: () => ({}) }))
import { POST } from './route'

const appeler = async (corps?: object) => {
  const r = await POST(new Request('http://x/api/fidelite/reprise', { method: 'POST', body: corps ? JSON.stringify(corps) : undefined }))
  return [r.status, await r.json()]
}

beforeEach(() => {
  vi.stubEnv('VERCEL_ENV', 'production')
  m.actif = false
  m.bons.mockReset().mockResolvedValue({ etiquettes: 3, fini: true })
  m.page.mockReset().mockResolvedValue({ aDater: 100, suite: null })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.unstubAllEnvs())

describe('POST /api/fidelite/reprise', () => {
  it('cagnotte fermée : aucun bon ouvert, aucun solde repris', async () => {
    expect(await appeler()).toEqual([200, { ok: true, actif: false }])
    expect(m.bons).not.toHaveBeenCalled()
  })

  it('ouverte : ouvre les bons des anciens membres', async () => {
    m.actif = true
    expect(await appeler({})).toEqual([200, { etiquettes: 3, fini: true }])
  })

  it('codes BS- : une page à la fois, même fermée ; hors production : rien', async () => {
    expect(await appeler({ codesBs: true, apres: 'c1' })).toEqual([200, { aDater: 100, suite: null }])
    expect(m.page).toHaveBeenCalledWith('c1')
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(await appeler({ codesBs: true })).toEqual([200, { ok: true, actif: false }])
    expect(m.page).toHaveBeenCalledTimes(1)
  })

  it('demande illisible : refusée ; panne : 500 sans détail', async () => {
    expect((await appeler({ codesBs: 'oui' }))[0]).toBe(400)
    m.page.mockRejectedValue(new Error('secret'))
    expect(await appeler({ codesBs: true })).toEqual([500, { error: 'indisponible' }])
  })
})
