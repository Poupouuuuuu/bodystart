import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ accepter: vi.fn() }))
vi.mock('@/lib/partenaires/ouverture', () => ({ PARTENAIRES_OUVERTS: true }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({ getLoyaltyAdminClient: () => 'base' }))
vi.mock('@/lib/loyalty/session', () => ({ resolveLoyaltyForSession: async () => ({ state: 'enrolled', shopify: { email: 'a@exemple.invalid' }, customer: { id: 'c1' } }) }))
vi.mock('@/lib/partenaires/programme', async (reel) => ({ ...(await reel<typeof import('@/lib/partenaires/programme')>()), accepter: m.accepter }))
import { POST } from './route'

const signer = async (o: object) => (await POST(new NextRequest('http://x/', { method: 'POST', body: JSON.stringify({ nom: ' Alex  Exemple ', accepte: true, version: 1, ...o }) }))).status
beforeEach(() => void m.accepter.mockReset())

describe('accepter l’accord', () => {
  it('un nom et la case suffisent ; pays par défaut : France', async () => {
    expect(await signer({})).toBe(200)
    expect(await signer({ adresse: '  ', pays: '', siret: '' })).toBe(200)
    for (const [, compte, champs] of m.accepter.mock.calls) {
      expect(compte).toEqual({ email: 'a@exemple.invalid', customerId: 'c1' })
      expect(champs).toEqual({ nom: 'Alex Exemple', adresse: null, pays: 'France', siret: null })
    }
  })
  it('refusé sans nom, sans la case, avec un SIRET faux ou une autre version', async () => {
    for (const o of [{ nom: ' ' }, { accepte: false }, { siret: '123' }, { version: 2 }]) expect(await signer(o)).toBe(400)
    expect(m.accepter).not.toHaveBeenCalled()
  })
})
