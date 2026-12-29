import { beforeAll, beforeEach, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ garde: new Map<string, unknown>(), duree: 0, panne: false }))
vi.mock('@upstash/redis', () => ({
  Redis: {
    fromEnv: () => ({
      set: async (k: string, v: unknown, o: { ex: number }) => ((m.duree = o.ex), m.garde.set(k, v)),
      get: async (k: string) => {
        if (m.panne) throw new Error('panne')
        return m.garde.get(k) ?? null
      },
      del: async (k: string) => m.garde.delete(k),
    }),
  },
}))
let o: typeof import('./ouverture-caisse')
beforeAll(async () => {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://exemple')
  o = await import('./ouverture-caisse')
  vi.unstubAllEnvs()
})
beforeEach(() => {
  m.garde.clear()
  m.panne = false
})

it('preuve de l’ouverture : la vente ou l’e-mail de ce jour-là, pour cette cagnotte, un an, une fois', async () => {
  await o.noterOuverture('c', { vente: '1', email: ' Ana@Exemple.fr' })
  expect(m.duree).toBe(365 * 24 * 3600)
  expect(JSON.stringify([...m.garde])).not.toMatch(/exemple/i)
  expect(await o.preuveOuverture('c', { email: 'ana@exemple.fr' })).toBe(true)
  expect(await o.preuveOuverture('c', { vente: '1' })).toBe(true)
  for (const [membre, preuve] of [['c', { email: 'b@exemple.fr' }], ['c', { vente: '2' }], ['d', { vente: '1' }], ['d', { email: 'ana@exemple.fr' }]] as const) {
    expect(await o.preuveOuverture(membre, preuve)).toBe(false)
  }
  await o.oublierOuverture('c')
  expect(await o.preuveOuverture('c', { vente: '1' })).toBe(false)
})

it('sans e-mail : seule la vente compte ; en panne : aucune preuve', async () => {
  await o.noterOuverture('c', { vente: '1', email: '' })
  expect(await o.preuveOuverture('c', { email: '' })).toBe(false)
  expect(await o.preuveOuverture('c', { vente: '1' })).toBe(true)
  m.panne = true
  vi.spyOn(console, 'error').mockImplementation(() => {})
  expect(await o.preuveOuverture('c', { vente: '1' })).toBe(false)
})
