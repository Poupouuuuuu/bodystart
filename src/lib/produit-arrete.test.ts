import { beforeEach, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const m = vi.hoisted(() => ({ enStock: [] as string[], admin: vi.fn(), upsert: vi.fn(async () => ({ error: null })) }))
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: m.admin }))
vi.mock('@/lib/shopify/disponibilite', () => ({ disponibiliteEnLigne: async (ids: string[]) => Object.fromEntries(ids.map((id) => [id, m.enStock.includes(id)])) }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({ getLoyaltyAdminClient: () => ({ from: () => ({ upsert: m.upsert }) }) }))
import { POST } from '@/app/api/stock-alert/route'
import { estArrete } from './produit-arrete'

beforeEach(() => {
  m.upsert.mockClear()
  m.enStock = []
})

it('étiquette « arrete », accent et majuscules compris, rien d’autre', () => {
  expect([['arrete'], ['Arrêté'], [' ARRETE ']].map(estArrete)).toEqual([true, true, true])
  expect([[], null, undefined, ['relance-25', 'arrete-bientot']].map(estArrete)).toEqual([false, false, false, false])
})

const demander = async (tags: string[]) => {
  m.admin.mockResolvedValue({ productVariant: { id: 'gid://shopify/ProductVariant/1', title: 'Neutre', inventoryItem: { id: 'gid://shopify/InventoryItem/2' }, product: { handle: 'x', title: 'X', status: 'ACTIVE', tags, variants: { nodes: [{ id: 'gid://shopify/ProductVariant/1' }, { id: 'gid://shopify/ProductVariant/3' }] } } } })
  return POST({ headers: new Headers(), json: async () => ({ email: 'essai@exemple.fr', variantId: 'gid://shopify/ProductVariant/1' }) } as unknown as NextRequest)
}

it('« Me prévenir » : refusé pour un produit arrêté et tout à zéro, enregistré sinon', async () => {
  const non = await demander(['arrete'])
  expect(non.status).toBe(410)
  expect(await non.json()).toEqual({ error: 'Ce produit ne sera pas réapprovisionné.' })
  expect(m.upsert).not.toHaveBeenCalled()
  expect((await demander(['whey'])).status).toBe(200)
  m.enStock = ['gid://shopify/ProductVariant/3']
  expect((await demander(['arrete'])).status).toBe(200)
  expect(m.upsert).toHaveBeenCalledTimes(2)
})
