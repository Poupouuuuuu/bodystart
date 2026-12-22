import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const admin = vi.hoisted(() => vi.fn())
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: admin }))
import { retirerBons, synchroniserBons, synchroniserDiamant } from './bons'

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

describe('étiquette du cadeau Diamant', () => {
  const LE = new Date('2028-02-01T12:00:00Z')
  const achat = (le: string, eligible: number, rembourse = 0) => ({ customer_id: 'c', eligible_cents: eligible, refunded_cents: rembourse, purchased_at: le })
  const base2 = (achats: object[], compte: object = {}) =>
    ({
      from: (table: string) => ({
        select: () => ({
          in: () =>
            table === 'loyalty_purchases'
              ? { gte: async () => ({ data: achats, error: null }) }
              : Promise.resolve({ data: [{ id: 'c', shopify_customer_id: 'gid://shopify/Customer/42', shopify_caisse_id: null, ...compte }], error: null }),
        }),
      }),
    }) as unknown as SupabaseClient

  it('1 200 € l’an passé : étiquette de cette année-là, sur le compte et la fiche de caisse', async () => {
    expect(await synchroniserDiamant(base2([achat('2027-12-30T12:00:00Z', 120_000)], { shopify_caisse_id: 'gid://shopify/Customer/43' }), ['c'], LE)).toBe(1)
    expect(admin.mock.calls.map((c) => c[1])).toEqual(['42', '43'].map((n) => ({ id: `gid://shopify/Customer/${n}`, poser: ['cagnotte-diamant-27'], retirer: [] })))
  })

  it('un remboursement fait repasser dessous : étiquette retirée', async () => {
    await synchroniserDiamant(base2([achat('2028-01-10T12:00:00Z', 130_000, 20_000)]), ['c'], LE)
    expect(admin.mock.calls[0][1]).toMatchObject({ poser: [], retirer: ['cagnotte-diamant-28'] })
  })

  it('seuil jamais atteint : aucun appel à Shopify', async () => {
    expect(await synchroniserDiamant(base2([achat('2028-01-10T12:00:00Z', 119_999)]), ['c'], LE)).toBe(0)
    expect(admin).not.toHaveBeenCalled()
  })

  it('départ du programme : bons et cadeaux des deux années retirés', async () => {
    await retirerBons(['42'], LE)
    expect(admin.mock.calls[0][1].retirer).toEqual(['cagnotte-5', 'cagnotte-10', 'cagnotte-20', 'cagnotte-diamant-27', 'cagnotte-diamant-28'])
  })
})
