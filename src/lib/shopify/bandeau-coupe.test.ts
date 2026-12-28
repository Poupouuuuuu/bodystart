import { beforeEach, describe, expect, it, vi } from 'vitest'

const { shopifyAdminFetch, shopifyFetch } = vi.hoisted(() => ({ shopifyAdminFetch: vi.fn(), shopifyFetch: vi.fn() }))
vi.mock('./client', () => ({ shopifyAdminFetch, shopifyFetch }))
vi.mock('next/cache', () => ({ unstable_cache: (f: unknown) => f }))
vi.mock('next/headers', () => ({ cookies: vi.fn() }))
import { clesCoupees } from './bandeau-coupe'
import { getSaison } from './saison'

const metachamp = (value: string | null) => shopifyAdminFetch.mockResolvedValue({ shop: { metafield: value === null ? null : { value } } })
const cles = async () => (await getSaison()).map((p) => p.cle).filter(Boolean)

describe('bandeau coupé depuis Shopify', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-28T12:00:00Z'), toFake: ['Date'] })
    shopifyFetch.mockResolvedValue({ shop: { metafield: null } })
  })
  it('lit une ou plusieurs clés, rien quand le métachamp est vide ou absent', async () => {
    metachamp('cadeaux-28-12, autre')
    expect(await clesCoupees()).toEqual(['cadeaux-28-12', 'autre'])
    for (const v of ['', null]) {
      metachamp(v)
      expect(await clesCoupees()).toEqual([])
    }
  })
  it('clé écrite : le bandeau disparaît du rendu ; clé absente ou Shopify en panne : il reste', async () => {
    metachamp('cadeaux-28-12')
    expect(await cles()).toEqual([])
    metachamp(null)
    expect(await cles()).toEqual(['cadeaux-28-12'])
    shopifyAdminFetch.mockRejectedValue(new Error('panne'))
    expect(await cles()).toEqual(['cadeaux-28-12'])
  })
})
