import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const admin = vi.hoisted(() => vi.fn())
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: admin }))
import { synchroniserBons } from './bons'

const ok = { tagsAdd: { userErrors: [] }, tagsRemove: { userErrors: [] } }
const update = vi.fn(() => ({ eq: vi.fn().mockResolvedValue({ error: null }) }))
const base = (l: object[]) => ({ from: () => ({ select: () => ({ in: vi.fn().mockResolvedValue({ data: l, error: null }) }), update }) }) as unknown as SupabaseClient
const fiche = (o: object = {}) => ({ id: 'c', shopify_customer_id: '42', loyalty_balance_cents: 1200, loyalty_debt_cents: 0, bon_max_cents: 0, ...o })

beforeEach(() => {
  admin.mockReset().mockResolvedValue(ok)
  update.mockClear()
})

describe('étiquettes de bons', () => {
  it('12 € : pose 5 et 10, retire 20', async () => {
    expect(await synchroniserBons(base([fiche()]), ['c', 'c', null])).toBe(1)
    expect(admin.mock.calls[0][1]).toEqual({ id: 'gid://shopify/Customer/42', poser: ['cagnotte-5', 'cagnotte-10'], retirer: ['cagnotte-20'] })
    expect(update).toHaveBeenCalledWith({ bon_max_cents: 1000 })
  })

  it('la dette compte ; déjà à jour ou sans compte Shopify : aucun appel', async () => {
    await synchroniserBons(base([fiche({ loyalty_debt_cents: 900, bon_max_cents: 1000 })]), ['c'])
    expect(admin.mock.calls[0][1].poser).toEqual([])
    admin.mockClear()
    await synchroniserBons(base([fiche({ bon_max_cents: 1000 }), fiche({ shopify_customer_id: null })]), ['c'])
    expect(admin).not.toHaveBeenCalled()
  })

  it('compte en ligne et fiche de caisse : les bons s’ouvrent sur les deux', async () => {
    await synchroniserBons(base([fiche({ shopify_caisse_id: 'gid://shopify/Customer/43', bon_max_cents: -1 })]), ['c'])
    expect(admin.mock.calls.map((c) => c[1].id)).toEqual(['gid://shopify/Customer/42', 'gid://shopify/Customer/43'])
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('Shopify refuse : rien n’est noté, le passage quotidien recommencera', async () => {
    admin.mockResolvedValue({ ...ok, tagsAdd: { userErrors: [{ message: 'non' }] } })
    expect(await synchroniserBons(base([fiche()]), ['c'])).toBe(0)
    expect(update).not.toHaveBeenCalled()
  })
})
