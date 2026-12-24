import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ admin: vi.fn() }))
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: m.admin }))
import { GET } from '@/app/api/fidelite/veille/route'
import { ventesManquantes } from './veille'

const MAINTENANT = new Date('2026-12-24T14:30:00Z')
const vente = (n: number, processedAt: string, o: object = {}) => ({
  id: `gid://shopify/Order/${n}`, name: `#${n}`, processedAt, test: false, cancelledAt: null, displayFinancialStatus: 'PAID', customer: null, ...o,
})
const base = (connues: string[], error: { message: string } | null = null) =>
  ({ from: () => ({ select: () => ({ in: async (_: string, refs: string[]) => ({ data: refs.filter((r) => connues.includes(r)).map((order_ref) => ({ order_ref })), error }) }) }) }) as unknown as SupabaseClient
const ecrit = () => JSON.parse(m.admin.mock.calls[1][1].m[0].value)

beforeEach(() => {
  m.admin.mockReset()
})
const shopify = (nodes: object[]) =>
  m.admin.mockResolvedValueOnce({ shop: { id: 'gid://shopify/Shop/1' }, orders: { nodes } }).mockResolvedValueOnce({ metafieldsSet: { userErrors: [] } })

describe('ventes jamais reçues', () => {
  it('le cas du 24/12 : la vente de 12 h 45 manque, celle de la veille est connue', async () => {
    shopify([vente(2412, '2026-12-24T13:46:54Z'), vente(2410, '2026-12-24T11:45:07Z', { customer: { id: 'gid://shopify/Customer/1' } }), vente(2409, '2026-12-23T20:05:58Z')])
    const r = await ventesManquantes(base(['2409']), MAINTENANT)
    expect(r).toMatchObject({ verifiees: 2, manquantes: [{ vente: '#2410', heure: '2026-12-24T11:45:07Z', client: true }] })
    expect(ecrit().etat).toMatch(/^ALERTE : 1 vente/)
    expect(m.admin.mock.calls[1][1].m[0]).toMatchObject({ namespace: 'bodystart', key: 'cagnotte_ventes_manquantes', type: 'json' })
    expect(JSON.stringify(ecrit())).not.toContain('Customer')
  })

  it('tout est arrivé : « ok », et l’heure du contrôle est écrite quand même', async () => {
    shopify([vente(2409, '2026-12-23T20:05:58Z')])
    await ventesManquantes(base(['2409']), MAINTENANT)
    expect(ecrit()).toEqual({ le: MAINTENANT.toISOString(), etat: 'ok', verifiees: 1, manquantes: [] })
  })

  it('ni essai, ni annulée, ni impayée, ni d’avant l’ouverture', async () => {
    shopify([
      vente(1, '2026-12-24T10:00:00Z', { test: true }),
      vente(2, '2026-12-24T10:00:00Z', { cancelledAt: '2026-12-24T10:05:00Z' }),
      vente(3, '2026-12-24T10:00:00Z', { displayFinancialStatus: 'PENDING' }),
      vente(4, '2026-12-23T10:30:54Z'),
    ])
    expect(await ventesManquantes(base([]), MAINTENANT)).toMatchObject({ etat: 'ok', verifiees: 0 })
    expect(m.admin.mock.calls[0][1].q).toBe("created_at:>='2026-12-23T10:58:00.000Z'")
  })

  it('base illisible : erreur, jamais un faux « ok »', async () => {
    shopify([vente(2410, '2026-12-24T11:45:07Z')])
    await expect(ventesManquantes(base([], { message: 'panne' }), MAINTENANT)).rejects.toThrow('panne')
    expect(m.admin).toHaveBeenCalledTimes(1)
  })

  it('sans le secret du cron : 401', async () => {
    vi.stubEnv('CRON_SECRET', 'x'.repeat(40))
    expect((await GET(new Request('http://localhost/api/fidelite/veille'))).status).toBe(401)
    vi.unstubAllEnvs()
  })
})

it('aucun code du site ne supprime une alerte Shopify (24/12/2026)', () => {
  const fichiers = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? fichiers(join(d, f)) : [join(d, f)]))
  const fautifs = fichiers('src').filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f) && /webhookSubscription(Delete|Update)/.test(readFileSync(f, 'utf8')))
  expect(fautifs).toEqual([])
})
