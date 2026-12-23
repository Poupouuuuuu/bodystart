import { expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ admin: vi.fn() }))
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: m.admin }))
import { retirerAnciennesAlertes } from './anciennes-alertes'

it('anciennes alertes : seulement celles des deux adresses de la cagnotte', async () => {
  const B = 'https://bodystart-nutrition.fr/api'
  m.admin.mockResolvedValueOnce({ webhookSubscriptions: { nodes: [{ id: '1', uri: `${B}/loyalty/shopify-webhook-refund` }, { id: '2', uri: `${B}/indexnow/webhook` }] } }).mockResolvedValue({ webhookSubscriptionDelete: { userErrors: [] } })
  expect(await retirerAnciennesAlertes()).toBe(1)
  expect(m.admin.mock.calls.slice(1).map((c) => c[1])).toEqual([{ id: '1' }])
})
