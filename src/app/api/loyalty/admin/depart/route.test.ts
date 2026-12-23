import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ admin: vi.fn(), retirer: vi.fn(), quitter: vi.fn(), lire: vi.fn(), partenaire: vi.fn() }))
vi.mock('@/lib/fidelite/ouverture', () => ({ CAGNOTTE_OUVERTE: true }))
vi.mock('@/lib/loyalty/admin', () => ({ requireAdmin: m.admin }))
vi.mock('@/lib/fidelite/bons', () => ({ retirerBons: m.retirer }))
vi.mock('@/lib/fidelite/moteur', () => ({ quitter: m.quitter }))
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: async () => ({ customerByIdentifier: null }) }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({ getLoyaltyAdminClient: () => ({ from: () => ({ select: () => ({ eq: (_: string, v: string) => ({ maybeSingle: () => m.lire(v) }) }) }) }) }))
vi.mock('@/lib/partenaires/programme', () => ({ estPartenaire: m.partenaire }))
import { GET, POST } from './route'

const URL_ = 'http://x/api/loyalty/admin/depart'
const partir = (telephone: unknown = '06 12 34 56 78') => POST(new NextRequest(URL_, { method: 'POST', body: JSON.stringify({ telephone }) }))

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset()
  m.admin.mockResolvedValue({ ok: true, email: 'e' })
  m.lire.mockResolvedValue({ data: { id: 'c', first_name: 'Ana', loyalty_balance_cents: 1200, shopify_customer_id: '1', shopify_caisse_id: '2' }, error: null })
  m.quitter.mockResolvedValue({ deja_parti: false, perdu_cents: 1200 })
  m.partenaire.mockResolvedValue(false)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('départ du programme', () => {
  it('réservé à l’équipe', async () => {
    m.admin.mockResolvedValue({ ok: false, status: 403 })
    expect([(await partir()).status, (await GET(new NextRequest(URL_))).status]).toEqual([403, 403])
    expect(m.quitter).not.toHaveBeenCalled()
  })

  it('montre ce qui sera perdu, puis ferme les bons avant d’effacer', async () => {
    expect(await (await GET(new NextRequest(`${URL_}?telephone=0612345678`))).json()).toEqual({ prenom: 'Ana', soldeCents: 1200 })
    expect(m.quitter).not.toHaveBeenCalled()
    expect(await (await partir()).json()).toEqual({ ok: true, perduCents: 1200 })
    expect(m.lire).toHaveBeenCalledWith('+33612345678')
    expect(m.retirer).toHaveBeenCalledWith(['1', '2'])
    expect(m.retirer.mock.invocationCallOrder[0]).toBeLessThan(m.quitter.mock.invocationCallOrder[0])
  })

  it('partenaire : refusé, on arrête d’abord son code', async () => {
    m.partenaire.mockResolvedValue(true)
    expect((await partir()).status).toBe(409)
    expect(m.retirer).not.toHaveBeenCalled()
    expect(m.quitter).not.toHaveBeenCalled()
  })

  it('Shopify ne répond pas : rien n’est effacé ; numéro inconnu ou invalide : 404', async () => {
    m.retirer.mockRejectedValue(new Error('panne'))
    expect((await partir()).status).toBe(500)
    expect(m.quitter).not.toHaveBeenCalled()
    m.lire.mockResolvedValue({ data: null, error: null })
    expect([(await partir()).status, (await partir('abc')).status, (await partir(12)).status]).toEqual([404, 404, 404])
  })
})
