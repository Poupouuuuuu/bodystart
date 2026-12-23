import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => {
  process.env.UPSTASH_REDIS_REST_URL = 'https://redis.exemple.invalid'
  return { admin: vi.fn(), set: vi.fn(), mget: vi.fn() }
})
vi.mock('@upstash/redis', () => ({ Redis: { fromEnv: () => ({ set: m.set, mget: m.mget }) } }))
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: m.admin }))
vi.mock('next/server', () => ({ after: (f: () => void) => f() }))
import { calculerBilan, noterWebhook, publierBilan } from './bilan'

const V = (n: number) => ({ variant_id: `gid://shopify/ProductVariant/${n}` })
/** Base de poche : `attente` lignes en attente, rendues page par page. */
function base(attente: { variant_id: string }[], envoyes = 3, dernier: string | null = '2026-12-20T08:00:00Z') {
  return {
    from: () => ({
      select: (_: string, o?: { head?: boolean }) => ({
        is: () => ({ order: () => ({ range: async (a: number, b: number) => ({ data: attente.slice(a, b + 1), error: null }) }) }),
        not: () => (o?.head ? Promise.resolve({ count: envoyes, error: null }) : { order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: dernier ? { notified_at: dernier } : null, error: null }) }) }) }),
      }),
    }),
  } as never
}

beforeEach(() => {
  m.admin.mockReset().mockResolvedValue({ shop: { id: 'gid://shopify/Shop/1' }, metafieldsSet: { userErrors: [] } })
  vi.stubEnv('VERCEL_ENV', 'production')
})
afterEach(() => vi.unstubAllEnvs())

describe('bilan des alertes', () => {
  it('compte par variante, au-delà de 1000 lignes, sans aucun e-mail', async () => {
    const b = await calculerBilan(base([...Array(1200).fill(V(7)), V(8), V(8), { variant_id: 'illisible' }]), new Date('2026-12-24T07:00:00Z'))
    expect(b).toEqual({ le: '2026-12-24T07:00:00.000Z', attente: { 7: 1200, 8: 2 }, attenteTotal: 1203, emailsEnvoyes: 3, dernierEnvoi: '2026-12-20T08:00:00Z' })
  })
  it('écrit dans la boutique en production seulement, et ne lève jamais', async () => {
    await publierBilan(base([V(7)]))
    const { metafields } = m.admin.mock.calls[1][1]
    expect(metafields[0]).toMatchObject({ namespace: 'bodystart', key: 'alertes_stock', type: 'json' })
    expect(metafields[0].value).not.toContain('@')
    m.admin.mockRejectedValue(new Error('panne'))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(publierBilan(base([]))).resolves.toBeUndefined()
    m.admin.mockClear()
    vi.stubEnv('VERCEL_ENV', 'preview')
    await publierBilan(base([]))
    noterWebhook('recue')
    expect(m.admin).not.toHaveBeenCalled()
  })
  it('preuve que l’alerte de Shopify arrive : une écriture par jour, refus compris', async () => {
    m.set.mockResolvedValueOnce('OK').mockResolvedValue(null)
    m.mget.mockResolvedValue(['2026-12-23T13:00:00Z', null])
    noterWebhook('recue')
    await vi.waitFor(() => expect(m.admin).toHaveBeenCalledTimes(2))
    expect(m.admin.mock.calls[1][1].metafields[0]).toMatchObject({ key: 'alertes_stock_webhook', value: JSON.stringify({ derniereRecue: '2026-12-23T13:00:00Z', derniereRefusee: null }) })
    noterWebhook('recue')
    await vi.waitFor(() => expect(m.set).toHaveBeenCalledTimes(2))
    expect(m.admin).toHaveBeenCalledTimes(2)
  })
})
