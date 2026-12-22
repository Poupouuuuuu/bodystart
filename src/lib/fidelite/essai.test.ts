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
  admin.mockReset().mockResolvedValue({ customer: { tags: ['vip', 'cagnotte-essai'], defaultAddress: { phone: '+33639980001' } } })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  etat.ouverte = false
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe('vente d’essai', () => {
  it('seulement la fiche étiquetée', async () => {
    expect(await venteDEssai(vente)).toMatchObject(vente)
    expect(admin.mock.calls[0][1]).toEqual({ id: 'gid://shopify/Customer/42' })
    for (const tags of [[], ['cagnotte-5'], ['cagnotte-essai-2']]) {
      admin.mockResolvedValue({ customer: { tags, defaultAddress: null } })
      expect(await venteDEssai(vente)).toBeNull()
    }
  })

  it('numéro absent de la vente : celui de l’adresse de la fiche ; présent : inchangé', async () => {
    expect((await venteDEssai(vente))?.customer?.default_address?.phone).toBe('+33639980001')
    const avec = { customer: { id: 42, phone: '+33600000001' } }
    expect(await venteDEssai(avec)).toBe(avec)
    const adresse = { customer: { id: 42, default_address: { phone: '+33600000002' } } }
    expect(await venteDEssai(adresse)).toBe(adresse)
  })

  it('sans client, hors production ou cagnotte ouverte : non, sans rien demander à Shopify', async () => {
    expect(await venteDEssai({ customer: null })).toBeNull()
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(await venteDEssai(vente)).toBeNull()
    vi.stubEnv('VERCEL_ENV', 'production')
    etat.ouverte = true
    expect(await venteDEssai(vente)).toBeNull()
    expect(admin).not.toHaveBeenCalled()
  })

  it('Shopify en panne ou trop lent : ancien moteur', async () => {
    admin.mockRejectedValue(new Error('panne'))
    expect(await venteDEssai(vente)).toBeNull()
    vi.useFakeTimers()
    admin.mockReturnValue(new Promise(() => {}))
    const r = venteDEssai(vente)
    await vi.advanceTimersByTimeAsync(4000)
    expect(await r).toBeNull()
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
