import { beforeEach, describe, expect, it, vi } from 'vitest'

// Contrôle du numéro à l'activation : fausse base en mémoire, avec les mêmes
// colonnes uniques que loyalty_customers.
type Ligne = Record<string, unknown> & { id: string }
const UNIQUES = ['phone', 'email', 'shopify_customer_id', 'referral_code']
let lignes: Ligne[] = []
let session = { id: '', email: '', firstName: '' }

const base = {
  from: () => ({
    select: () => ({
      eq: (c: string, v: unknown) => ({ maybeSingle: async () => ({ data: lignes.find((l) => l[c] === v) ?? null, error: null }) }),
    }),
    insert: (p: Record<string, unknown>) => ({
      select: () => ({
        single: async () => {
          const c = UNIQUES.find((u) => p[u] != null && lignes.some((l) => l[u] === p[u]))
          if (c) return { data: null, error: { code: '23505', message: `unique constraint "loyalty_customers_${c}_key"` } }
          const l = { id: `L${lignes.length + 1}`, loyalty_balance_cents: 0, has_first_purchase: false, ...p }
          lignes.push(l)
          return { data: l, error: null }
        },
      }),
    }),
    update: (p: Record<string, unknown>) => ({
      eq: async (c: string, v: unknown) => {
        lignes.filter((l) => l[c] === v).forEach((l) => Object.assign(l, p))
        return { error: null }
      },
    }),
  }),
}

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({ getLoyaltyAdminClient: () => base }))
vi.mock('@/lib/loyalty/referral-shopify', () => ({ ensureReferralCodeShopify: async () => {} }))
// Le reste du programme ouvert est contrôlé par cagnotte.test.ts.
vi.mock('@/lib/fidelite/fiches', () => ({ ficheParTelephone: async () => null, cagnotteDeLaFiche: async () => null }))
vi.mock('@/lib/fidelite/retrouver', () => ({ retrouverParEmail: async () => null }))
vi.mock('@/lib/fidelite/moteur', () => ({ adherer: async () => {} }))
vi.mock('@/lib/fidelite/bons', () => ({ ecrireTelephone: async () => {} }))
vi.mock('@/lib/loyalty/session', () => ({ resolveLoyaltyForSession: async () => ({ state: 'not_enrolled', shopify: { ...session } }) }))

import { POST } from './route'

const compte = (n: number) => ({ id: `gid://shopify/Customer/${n}`, email: `client${n}@exemple.invalid`, firstName: `Client ${n}` })
async function activer(phone: string) {
  const r = await POST(new Request('https://exemple.invalid/', { method: 'POST', body: JSON.stringify({ phone, accord: true }) }) as never)
  return { status: r.status, corps: await r.json() }
}
const fiche = (p: Partial<Ligne>): Ligne => ({
  id: 'F1', phone: '+33600000001', email: null, first_name: 'Boutique', last_name: null, referral_code: 'BS-FFFFF',
  referred_by_code: null, shopify_customer_id: null, loyalty_balance_cents: 0, has_first_purchase: true, source: 'in_store', ...p,
})

describe('contrôle du numéro à l’activation', () => {
  beforeEach(() => {
    lignes = []
    session = compte(1)
  })

  it('numéro nouveau : la cagnotte est créée pour ce compte', async () => {
    const r = await activer('06 00 00 00 01')
    expect(r.status).toBe(200)
    expect(r.corps.customer.loyaltyBalanceCents).toBe(0)
    expect(lignes).toHaveLength(1)
    expect(lignes[0]).toMatchObject({ phone: '+33600000001', shopify_customer_id: session.id, email: session.email })
  })

  it.each([
    ['sans e-mail ni compte, solde nul', fiche({})],
    ['sans e-mail ni compte, avec un solde', fiche({ loyalty_balance_cents: 2500 })],
    ['avec un autre e-mail', fiche({ email: 'autre@exemple.invalid' })],
    ['reliée à un autre compte', fiche({ email: 'autre@exemple.invalid', shopify_customer_id: 'gid://shopify/Customer/9', loyalty_balance_cents: 2500 })],
  ])('numéro déjà connu, %s : même réponse, fiche inchangée', async (_cas, f) => {
    lignes = [f]
    const avant = structuredClone(f)
    const r = await activer('+33600000001')
    expect(r).toEqual({ status: 409, corps: { error: 'phone_refused' } })
    expect(lignes).toEqual([avant])
  })

  it('deux comptes au même instant avec le même numéro : un seul passe', async () => {
    const a = activer('0600000001')
    session = compte(2)
    const b = activer('0600000001')
    expect((await Promise.all([a, b])).map((r) => r.status).sort()).toEqual([200, 409])
    expect(lignes).toHaveLength(1)
  })

  it('double envoi du même compte : une seule fiche, deux réponses positives', async () => {
    const r = await Promise.all([activer('0600000001'), activer('0600000001')])
    expect(r.map((x) => x.status)).toEqual([200, 200])
    expect(lignes).toHaveLength(1)
  })
})
