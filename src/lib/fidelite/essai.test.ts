import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const etat = vi.hoisted(() => ({ ouverte: false }))
vi.mock('./ouverture', () => ({
  get CAGNOTTE_OUVERTE() {
    return etat.ouverte
  },
}))
const admin = vi.hoisted(() => vi.fn())
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: admin }))
import { commandeDEssai, venteDEssai } from './essai'

const vente: Parameters<typeof venteDEssai>[0] = { customer: { id: 42 } }
const base = (r: object) => () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => r }) }) }) }) as unknown as SupabaseClient

beforeEach(() => {
  vi.stubEnv('VERCEL_ENV', 'production')
  admin.mockReset().mockResolvedValue({ customer: { tags: ['vip', 'cagnotte-essai'] } })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  etat.ouverte = false
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe('vente d’essai', () => {
  it('seulement la fiche étiquetée', async () => {
    expect(await venteDEssai(vente)).toBe(true)
    expect(admin.mock.calls[0][1]).toEqual({ id: 'gid://shopify/Customer/42' })
    // Forfait Basic : un champ personnel ferait refuser toute la lecture.
    expect(admin.mock.calls[0][0]).not.toMatch(/phone|address|email|name/i)
    for (const tags of [[], ['cagnotte-5'], ['cagnotte-essai-2']]) {
      admin.mockResolvedValue({ customer: { tags } })
      expect(await venteDEssai(vente)).toBe(false)
    }
  })

  it('sans client, hors production ou cagnotte ouverte : non, sans rien demander à Shopify', async () => {
    expect(await venteDEssai({ customer: null })).toBe(false)
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(await venteDEssai(vente)).toBe(false)
    vi.stubEnv('VERCEL_ENV', 'production')
    etat.ouverte = true
    expect(await venteDEssai(vente)).toBe(false)
    expect(admin).not.toHaveBeenCalled()
  })

  it('Shopify en panne ou trop lent : ancien moteur', async () => {
    admin.mockRejectedValue(new Error('panne'))
    expect(await venteDEssai(vente)).toBe(false)
    vi.useFakeTimers()
    admin.mockReturnValue(new Promise(() => {}))
    const r = venteDEssai(vente)
    await vi.advanceTimersByTimeAsync(4000)
    expect(await r).toBe(false)
  })
})

it('remboursement : suit le nouveau moteur seulement si la commande y est passée', async () => {
  expect(await commandeDEssai(base({ data: { order_ref: '1' }, error: null }), '1')).toBe(true)
  expect(await commandeDEssai(base({ data: null, error: null }), '1')).toBe(false)
  expect(await commandeDEssai(base({ data: null, error: { message: 'table absente' } }), '1')).toBe(false)
  vi.stubEnv('VERCEL_ENV', 'preview')
  const jamais = vi.fn()
  expect(await commandeDEssai(jamais, '1')).toBe(false)
  expect(jamais).not.toHaveBeenCalled()
})
