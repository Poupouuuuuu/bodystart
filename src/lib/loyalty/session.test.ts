import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest'

// Mocks
vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}))
vi.mock('@/lib/shopify/customer-server', () => ({
  getCustomer: vi.fn(),
}))
vi.mock('./supabase-admin', () => ({
  getLoyaltyAdminClient: vi.fn(),
}))

// Les deux connexions existent : chaque test dit laquelle est allumée.
const mode = vi.hoisted(() => ({ parCode: false }))
vi.mock('@/lib/connexion-code/config', () => ({
  get CONNEXION_PAR_CODE() {
    return mode.parCode
  },
}))
vi.mock('@/lib/connexion-code/session', () => ({ clientParCode: vi.fn() }))

import { cookies } from 'next/headers'
import { clientParCode } from '@/lib/connexion-code/session'
import { getCustomer } from '@/lib/shopify/customer-server'
import { getLoyaltyAdminClient } from './supabase-admin'
import { resolveLoyaltyForSession } from './session'

const TOKEN_COOKIE = 'body-start-customer-token'

function mockCookies(value: string | undefined) {
  vi.mocked(cookies).mockReturnValue({
    get: (name: string) => (name === TOKEN_COOKIE && value ? { value } : undefined),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any)
}

function mockSupabaseChain(returns: { data: unknown; error: unknown }) {
  const maybeSingle = vi.fn().mockResolvedValue(returns)
  const eq = vi.fn().mockReturnValue({ maybeSingle })
  const select = vi.fn().mockReturnValue({ eq, in: vi.fn().mockResolvedValue({ data: returns.data ? [returns.data] : [], error: null }) })
  const update = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) })
  const from = vi.fn().mockReturnValue({ select, update })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  vi.mocked(getLoyaltyAdminClient).mockReturnValue({ from } as any)
  return { from, select, eq, maybeSingle, update }
}

describe('resolveLoyaltyForSession', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('logged_out : pas de cookie', async () => {
    mockCookies(undefined)
    const result = await resolveLoyaltyForSession()
    expect(result.state).toBe('logged_out')
  })

  it('logged_out : token Shopify invalide (getCustomer renvoie null)', async () => {
    mockCookies('expired-token')
    vi.mocked(getCustomer).mockResolvedValue(null)
    const result = await resolveLoyaltyForSession()
    expect(result.state).toBe('logged_out')
  })

  it('enrolled : match par shopify_customer_id', async () => {
    mockCookies('valid-token')
    vi.mocked(getCustomer).mockResolvedValue({
      id: 'gid://shopify/Customer/123',
      email: 'a@b.fr',
      firstName: 'Adam',
      lastName: 'L',
      phone: null,
      createdAt: '2026-01-01',
    })
    mockSupabaseChain({
      data: {
        id: 'loy-1',
        phone: '+33611111111',
        email: 'a@b.fr',
        first_name: 'Adam',
        shopify_customer_id: 'gid://shopify/Customer/123',
        referral_code: 'BS-XXXX1',
        loyalty_balance_cents: 1500,
        has_first_purchase: true,
        referral_commission_until: '2027-01-01',
      },
      error: null,
    })

    const result = await resolveLoyaltyForSession()
    expect(result.state).toBe('enrolled')
    if (result.state === 'enrolled') {
      expect(result.customer.id).toBe('loy-1')
      expect(result.customer.loyaltyBalanceCents).toBe(1500)
    }
  })

  it('not_enrolled : pas trouve par shopify_id ni par email', async () => {
    mockCookies('valid-token')
    vi.mocked(getCustomer).mockResolvedValue({
      id: 'gid://shopify/Customer/999',
      email: 'new@user.fr',
      firstName: 'Nouvel',
      lastName: '',
      phone: null,
      createdAt: '2026-01-01',
    })
    // Ni par compte, ni par e-mail
    const maybeSingle = vi.fn()
      .mockResolvedValueOnce({ data: null, error: null }) // email
    const eq = vi.fn().mockReturnValue({ maybeSingle })
    const select = vi.fn().mockReturnValue({ eq, in: vi.fn().mockResolvedValue({ data: [], error: null }) })
    const from = vi.fn().mockReturnValue({ select })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(getLoyaltyAdminClient).mockReturnValue({ from } as any)

    const result = await resolveLoyaltyForSession()
    expect(result.state).toBe('not_enrolled')
    if (result.state === 'not_enrolled') {
      expect(result.shopify.email).toBe('new@user.fr')
    }
  })

  it('enrolled + auto-upgrade : trouve par email sans shopify_customer_id, on update', async () => {
    mockCookies('valid-token')
    vi.mocked(getCustomer).mockResolvedValue({
      id: 'gid://shopify/Customer/555',
      email: 'boutique@client.fr',
      firstName: 'Old',
      lastName: '',
      phone: null,
      createdAt: '2026-01-01',
    })
    const updateEq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn().mockReturnValue({ eq: updateEq })
    const maybeSingle = vi.fn()
      .mockResolvedValueOnce({
        data: {
          id: 'loy-2',
          phone: '+33622222222',
          email: 'boutique@client.fr',
          first_name: 'Old',
          shopify_customer_id: null,
          referral_code: 'BS-XXXX2',
          loyalty_balance_cents: 500,
          has_first_purchase: false,
          referral_commission_until: null,
        },
        error: null,
      })
    const eq = vi.fn().mockReturnValue({ maybeSingle })
    const select = vi.fn().mockReturnValue({ eq, in: vi.fn().mockResolvedValue({ data: [], error: null }) })
    const from = vi.fn().mockReturnValue({ select, update })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(getLoyaltyAdminClient).mockReturnValue({ from } as any)

    const result = await resolveLoyaltyForSession()
    expect(result.state).toBe('enrolled')
    if (result.state === 'enrolled') {
      expect(result.customer.id).toBe('loy-2')
    }
    expect(update).toHaveBeenCalledWith({ shopify_customer_id: 'gid://shopify/Customer/555' })
  })

  describe('compte relié à la fiche', () => {
    const fiche = {
      id: 'loy-3', phone: '+33600000003', email: 'c@exemple.invalid', first_name: 'C', referral_code: 'BS-CCCCC',
      loyalty_balance_cents: 0, has_first_purchase: true, referral_commission_until: null, created_at: '2026-08-01T10:00:00Z',
    }
    const connecter = (id: string, createdAt: string, parCompte: unknown[], parEmail: unknown) => {
      mockCookies('valid-token')
      vi.mocked(getCustomer).mockResolvedValue({
        id: `gid://shopify/Customer/${id}`, email: 'c@exemple.invalid', firstName: 'C', lastName: '', phone: null, createdAt,
        
      })
      const parIds = vi.fn().mockResolvedValue({ data: parCompte, error: null })
      const maybeSingle = vi.fn().mockResolvedValue({ data: parEmail, error: null })
      const select = vi.fn().mockReturnValue({ in: parIds, eq: vi.fn().mockReturnValue({ maybeSingle }) })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      vi.mocked(getLoyaltyAdminClient).mockReturnValue({ from: vi.fn().mockReturnValue({ select }) } as any)
      return parIds
    }

    it('fiche créée par une commande (identifiant sans gid) : retrouvée', async () => {
      const parIds = connecter('777', '2026-05-01T10:00:00Z', [{ ...fiche, shopify_customer_id: '777' }], null)
      const r = await resolveLoyaltyForSession()
      expect(r.state).toBe('enrolled')
      expect(parIds).toHaveBeenCalledWith('shopify_customer_id', ['gid://shopify/Customer/777', '777'])
    })

    it('fiche reliée à un autre compte : e-mail accepté seulement si le compte connecté est plus ancien', async () => {
      const autre = { ...fiche, shopify_customer_id: '111' }
      connecter('888', '2026-12-01T10:00:00Z', [], autre)
      expect((await resolveLoyaltyForSession()).state).toBe('not_enrolled')
      connecter('888', '2026-05-01T10:00:00Z', [], autre)
      expect((await resolveLoyaltyForSession()).state).toBe('enrolled')
    })
  })
})

describe('connexion par code', () => {
  const compte = { id: 'gid://shopify/Customer/42', email: 'a@exemple.fr', firstName: 'Ana', lastName: '', phone: null, createdAt: '2026-01-01T00:00:00Z' }
  const fiche = {
    id: 'uuid', phone: '+33600000042', email: 'a@exemple.fr', first_name: 'Ana', referral_code: 'BS-AAAAA', loyalty_balance_cents: 500,
    has_first_purchase: true, referral_commission_until: null, shopify_customer_id: null, created_at: '2026-06-01T00:00:00Z',
  }
  const base = () => {
    const update = vi.fn(() => ({ eq: vi.fn().mockResolvedValue({ error: null }) }))
    const select = vi.fn(() => ({
      in: vi.fn().mockResolvedValue({ data: [], error: null }),
      eq: vi.fn(() => ({ maybeSingle: vi.fn().mockResolvedValue({ data: fiche, error: null }) })),
    }))
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(getLoyaltyAdminClient).mockReturnValue({ from: () => ({ select, update }) } as any)
    return update
  }
  beforeEach(() => {
    mode.parCode = true
    vi.mocked(getCustomer).mockReset()
    vi.mocked(clientParCode).mockReset().mockResolvedValue(compte)
  })
  afterEach(() => {
    mode.parCode = false
    vi.unstubAllEnvs()
  })

  it('le client vient de la session par code, jamais de l’ancien cookie', async () => {
    mockCookies('ancien-jeton')
    base()
    expect(await resolveLoyaltyForSession()).toMatchObject({ state: 'enrolled', customer: { loyaltyBalanceCents: 500 } })
    expect(getCustomer).not.toHaveBeenCalled()
    vi.mocked(clientParCode).mockResolvedValue(null)
    expect(await resolveLoyaltyForSession()).toEqual({ state: 'logged_out' })
  })

  it('un aperçu lit la fiche sans jamais l’écrire', async () => {
    const update = base()
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect((await resolveLoyaltyForSession()).state).toBe('enrolled')
    expect(update).not.toHaveBeenCalled()
    vi.stubEnv('VERCEL_ENV', 'production')
    await resolveLoyaltyForSession()
    expect(update).toHaveBeenCalledWith({ shopify_customer_id: compte.id })
  })
})
