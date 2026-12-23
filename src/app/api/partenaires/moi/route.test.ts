import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ accepter: vi.fn(), envoyer: vi.fn() }))
vi.mock('@/lib/partenaires/ouverture', () => ({ PARTENAIRES_OUVERTS: true }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({ getLoyaltyAdminClient: () => 'base' }))
vi.mock('@/lib/loyalty/session', () => ({ resolveLoyaltyForSession: async () => ({ state: 'enrolled', shopify: { email: 'a@exemple.invalid' }, customer: { id: 'c1' } }) }))
vi.mock('@/lib/partenaires/programme', async (reel) => ({ ...(await reel<typeof import('@/lib/partenaires/programme')>()), accepter: m.accepter }))
vi.mock('@/lib/partenaires/emails', async (reel) => ({ ...(await reel<typeof import('@/lib/partenaires/emails')>()), envoyer: m.envoyer }))
import { RefusPartenaire } from '@/lib/partenaires/programme'
import { POST } from './route'

const signer = async (o: object) => (await POST(new NextRequest('http://x/', { method: 'POST', body: JSON.stringify({ nom: ' Alex  Exemple ', accepte: true, version: 1, ...o }) }))).status
beforeEach(() => {
  m.accepter.mockReset()
  m.envoyer.mockReset().mockResolvedValue(true)
})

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
  it('échec : jamais « actif », et l’équipe est prévenue ; refus normal : pas d’e-mail', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    m.accepter.mockRejectedValue(new Error('Shopify ne répond pas'))
    expect(await signer({})).toBe(500)
    expect(m.envoyer.mock.calls[0][0]).toMatchObject({ replyTo: 'a@exemple.invalid', text: expect.stringContaining('Shopify ne répond pas') })
    m.accepter.mockRejectedValue(new RefusPartenaire('code_pris'))
    expect(await signer({})).toBe(409)
    expect(m.envoyer).toHaveBeenCalledTimes(2)
    for (const r of ['introuvable', 'cagnotte'] as const) {
      m.accepter.mockRejectedValue(new RefusPartenaire(r))
      expect(await signer({})).toBe(409)
    }
    expect(m.envoyer).toHaveBeenCalledTimes(2)
  })
})
