import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ admin: vi.fn(), ouvrir: vi.fn(), retard: vi.fn(), bons: vi.fn() }))
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: m.admin }))
vi.mock('./moteur', () => ({ ouvrir: m.ouvrir, bonsEnRetard: m.retard }))
vi.mock('./bons', () => ({ synchroniserBons: m.bons }))
import { retirerAnciennesAlertes } from './anciennes-alertes'
import { DATER_CODES_BS, pageCodesBs, reprendreBons } from './reprise'

const sansBon = vi.fn()
const db = {
  from: () => ({ update: (o: object) => ({ eq: (c: string, v: number) => ({ lt: async (c2: string, v2: number) => (sansBon(o, c, v, c2, v2), { error: null }) }) }) }),
} as unknown as SupabaseClient
const loin = () => Date.now() + 60_000
const remise = (n: number, code: string, o: object = {}) => ({
  id: `gid://shopify/DiscountNode/${n}`,
  discount: {
    __typename: 'DiscountCodeBasic', title: `Parrainage ${code} (secret@exemple.fr)`, status: 'ACTIVE', endsAt: null, codes: { nodes: [{ code }] },
    customerGets: { value: { __typename: 'DiscountAmount', amount: { amount: '10.0' } } },
    minimumRequirement: { __typename: 'DiscountMinimumSubtotal', greaterThanOrEqualToSubtotal: { amount: '60.0' } }, ...o,
  },
})
const page = (nodes: object[], fin: string | null = null) => ({ discountNodes: { pageInfo: { hasNextPage: !!fin, endCursor: fin }, nodes } })

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset()
  m.bons.mockResolvedValue(1)
})

describe('bons des anciens membres à l’ouverture', () => {
  it('reprend les soldes une fois, puis étiquette jusqu’à ce qu’il n’en reste plus, sans dépasser le rythme', async () => {
    vi.useFakeTimers()
    const attentes = vi.spyOn(globalThis, 'setTimeout')
    m.retard.mockResolvedValueOnce(['a', 'b', 'c', 'd', 'e']).mockResolvedValueOnce(['f']).mockResolvedValue([])
    const r = reprendreBons(db, loin())
    await vi.runAllTimersAsync()
    expect(await r).toEqual({ etiquettes: 6, fini: true })
    expect(m.ouvrir).toHaveBeenCalledTimes(1)
    expect(attentes.mock.calls.map((c) => c[1])).toEqual([1600, 1600, 1600])
    // Sous 5 € : noté en base d'un coup, aucune demande à Shopify.
    expect(sansBon.mock.calls).toEqual([[{ bon_max_cents: 0 }, 'bon_max_cents', -1, 'loyalty_balance_cents', 500]])
    attentes.mockRestore()
    vi.useRealTimers()
  })

  it('échéance dépassée ou Shopify qui refuse tout : s’arrête, à rappeler', async () => {
    m.retard.mockResolvedValue(['a'])
    expect(await reprendreBons(db, Date.now() - 1)).toEqual({ etiquettes: 0, fini: false })
    m.bons.mockResolvedValue(0)
    expect(await reprendreBons(db, loin())).toEqual({ etiquettes: 0, fini: false })
  })
})

describe('codes BS-', () => {
  it('par défaut : compte seulement, n’écrit rien, ne rend ni titre ni e-mail', async () => {
    expect(DATER_CODES_BS).toBe(false)
    m.admin.mockResolvedValue(page([remise(1, 'BS-AAAAA'), remise(2, 'BS-BBBBB', { endsAt: '2027-03-31T21:59:59Z' }), remise(3, 'BON5', { title: 'Cagnotte' })], 'suite1'))
    const r = await pageCodesBs(null)
    expect(r).toMatchObject({ aDater: 1, dejaDates: 1, anomalies: [], aRegarder: [], dates: 0, suite: 'suite1' })
    expect(m.admin).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(r)).not.toMatch(/exemple|Parrainage/)
  })

  it('après accord : seule la date de fin change', async () => {
    m.admin.mockResolvedValueOnce(page([remise(1, 'BS-AAAAA'), remise(2, 'BS-BBBBB')])).mockResolvedValueOnce({ c0: { userErrors: [] }, c1: { userErrors: [{ message: 'non' }] } })
    expect(await pageCodesBs(null, true)).toMatchObject({ dates: 1, refus: ['non'], suite: null })
    expect(m.admin.mock.calls[1][0]).toContain('basicCodeDiscount: { endsAt: "2027-03-31T21:59:59Z" }')
  })
})

it('anciennes alertes : seulement celles des deux adresses de la cagnotte', async () => {
  const B = 'https://bodystart-nutrition.fr/api'
  m.admin.mockResolvedValueOnce({ webhookSubscriptions: { nodes: [{ id: '1', uri: `${B}/loyalty/shopify-webhook-refund` }, { id: '2', uri: `${B}/indexnow/webhook` }] } }).mockResolvedValue({ webhookSubscriptionDelete: { userErrors: [] } })
  expect(await retirerAnciennesAlertes()).toBe(1)
  expect(m.admin.mock.calls.slice(1).map((c) => c[1])).toEqual([{ id: '1' }])
})
