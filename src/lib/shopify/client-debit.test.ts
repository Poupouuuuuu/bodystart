import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const reponse = (corps: object) => ({ ok: true, status: 200, json: async () => corps })
const refus = { errors: [{ message: 'Throttled', extensions: { code: 'THROTTLED' } }] }
const appel = vi.fn()
let admin: typeof import('./client').shopifyAdminFetch

beforeEach(async () => {
  vi.stubEnv('SHOPIFY_ADMIN_API_ACCESS_TOKEN', 'x')
  vi.stubEnv('NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN', 'test.myshopify.com')
  vi.stubGlobal('fetch', appel.mockReset())
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.resetModules()
  admin = (await import('./client')).shopifyAdminFetch
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('limite de débit : la même demande repart après 1 s, puis 2 s', async () => {
  appel.mockResolvedValueOnce(reponse(refus)).mockResolvedValueOnce(reponse(refus)).mockResolvedValue(reponse({ data: { ok: 1 } }))
  const r = admin('query { ok }', { a: 1 })
  await vi.advanceTimersByTimeAsync(999)
  expect(appel).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(2001)
  expect(await r).toEqual({ ok: 1 })
  expect(new Set(appel.mock.calls.map((c) => c[1].body)).size).toBe(1)
})

it('toujours refusée : erreur après trois essais', async () => {
  appel.mockResolvedValue(reponse(refus))
  const r = expect(admin('query { ok }')).rejects.toThrow('Throttled')
  await vi.runAllTimersAsync()
  await r
  expect(appel).toHaveBeenCalledTimes(3)
})

it('autre erreur : jamais refaite', async () => {
  appel.mockResolvedValue(reponse({ errors: [{ message: 'access denied' }] }))
  await expect(admin('query { ok }')).rejects.toThrow('access denied')
  expect(appel).toHaveBeenCalledTimes(1)
})
