import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const admin = vi.hoisted(() => vi.fn())
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: admin }))
import { cagnotteParTelephone, relierAnciens } from './fiches'

type Ligne = { id: string; phone: string; shopify_customer_id?: string | null; shopify_caisse_id?: string | null }
const ecrits: [string, object][] = []
const base = (lignes: Ligne[], refusees: string[] = []) =>
  ({
    from: () => ({
      select: () => {
        let r = lignes
        const q = {
          eq: (c: keyof Ligne, v: string) => ((r = r.filter((l) => l[c] === v)), q),
          in: (c: keyof Ligne, v: string[]) => ((r = r.filter((l) => v.includes(String(l[c])))), q),
          like: () => ((r = r.filter((l) => l.phone.startsWith('+'))), q),
          is: () => q,
          gt: (_: string, v: string) => ((r = r.filter((l) => l.id > v)), q),
          order: () => q,
          limit: () => q,
          maybeSingle: async () => ({ data: r[0] ?? null, error: null }),
          then: (ok: (x: object) => unknown) => Promise.resolve({ data: r, error: null }).then(ok),
        }
        return q
      },
      update: (o: object) => ({
        eq: (_: string, id: string) => ({ is: async () => (refusees.includes(id) ? { error: { code: '23505', message: '' } } : (ecrits.push([id, o]), { error: null })) }),
      }),
    }),
  }) as unknown as SupabaseClient

beforeEach(() => {
  admin.mockReset()
  ecrits.length = 0
})

describe('cagnotte d’un numéro', () => {
  it('connu en base : sans rien demander à Shopify', async () => {
    expect(await cagnotteParTelephone(base([{ id: 'c', phone: '+33600000001' }]), '+33600000001', 'id')).toMatchObject({ id: 'c' })
    expect(admin).not.toHaveBeenCalled()
  })

  it('cagnotte née en caisse : retrouvée par la fiche Shopify du numéro', async () => {
    admin.mockResolvedValue({ customerByIdentifier: { id: 'gid://shopify/Customer/42' } })
    expect(await cagnotteParTelephone(base([{ id: 'c', phone: 'fiche:42', shopify_customer_id: 'gid://shopify/Customer/42' }]), '+33600000001', 'id')).toMatchObject({ id: 'c' })
    expect(await cagnotteParTelephone(base([{ id: 'd', phone: '+33600000002', shopify_caisse_id: 'gid://shopify/Customer/42' }]), '+33600000001', 'id')).toMatchObject({ id: 'd' })
  })

  it('numéro inconnu partout : rien', async () => {
    admin.mockResolvedValue({ customerByIdentifier: null })
    expect(await cagnotteParTelephone(base([]), '+33600000001', 'id')).toBeNull()
  })
})

describe('anciens membres reliés à leur fiche', () => {
  const membres = [1, 2, 3].map((n) => ({ id: `0000000${n}`, phone: `+3360000000${n}` }))

  it('note la fiche trouvée ; numéro sans fiche ou fiche déjà prise : rien', async () => {
    admin.mockResolvedValue({ f0: { id: 'gid://shopify/Customer/1' }, f1: null, f2: { id: 'gid://shopify/Customer/3' } })
    expect(await relierAnciens(base([...membres, { id: '9', phone: 'fiche:9' }], ['00000003']))).toEqual({ vus: 3, relies: 1, fini: true })
    expect(ecrits).toEqual([['00000001', { shopify_caisse_id: 'gid://shopify/Customer/1', bon_max_cents: -1 }]])
    expect(admin.mock.calls[0][1]).toEqual({ t0: '+33600000001', t1: '+33600000002', t2: '+33600000003' })
  })

  it('un lot par seconde au plus, dix écritures à la fois', async () => {
    vi.useFakeTimers()
    const attentes = vi.spyOn(globalThis, 'setTimeout')
    admin.mockImplementation(async (_: string, v: object) => Object.fromEntries(Object.keys(v).map((k) => [k.replace('t', 'f'), { id: `gid://shopify/Customer/${k}` }])))
    const r = relierAnciens(base(Array.from({ length: 120 }, (_, i) => ({ id: `m${String(i).padStart(3, '0')}`, phone: `+336${i}` }))))
    await vi.runAllTimersAsync()
    expect(await r).toEqual({ vus: 120, relies: 120, fini: true })
    expect(attentes.mock.calls.map((c) => c[1])).toEqual([1000, 1000])
    attentes.mockRestore()
    vi.useRealTimers()
  })

  it('s’arrête à l’échéance, la nuit suivante reprend', async () => {
    expect(await relierAnciens(base(membres), Date.now() - 1)).toEqual({ vus: 0, relies: 0, fini: false })
    expect(admin).not.toHaveBeenCalled()
  })
})
