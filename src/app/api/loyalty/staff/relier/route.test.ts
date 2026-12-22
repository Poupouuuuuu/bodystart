import { beforeEach, describe, expect, it, vi } from 'vitest'

const etat = vi.hoisted(() => ({ staff: null as object | null, reponse: {} as object, ecrit: null as object | null, avant: null as object | null, ouverte: false }))
vi.mock('@/lib/fidelite/ouverture', () => ({
  get CAGNOTTE_OUVERTE() {
    return etat.ouverte
  },
}))
vi.mock('@/lib/loyalty/staff-session', () => ({ getStaffFromRequest: async () => etat.staff }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({
  getLoyaltyAdminClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: etat.avant, error: null }) }) }),
      update: (p: object) => {
        etat.ecrit = p
        return { eq: () => ({ select: async () => etat.reponse }) }
      },
    }),
  }),
}))
import { POST } from './route'

const ID = '11111111-1111-4111-8111-111111111111'
const envoyer = (corps: unknown) =>
  POST(new Request('https://exemple.invalid/', { method: 'POST', body: JSON.stringify(corps) })).then((r) => r.status)

describe('caisse : relier une cagnotte à un compte en ligne', () => {
  beforeEach(() => Object.assign(etat, { staff: { id: 's' }, reponse: { data: [{ id: ID }], error: null }, ecrit: null, avant: { shopify_customer_id: '42', shopify_caisse_id: null }, ouverte: false }))

  it('réservé à la caisse', async () => {
    etat.staff = null
    expect(await envoyer({ customerId: ID, email: 'a@exemple.invalid' })).toBe(401)
    expect(etat.ecrit).toBeNull()
  })

  it('note l’e-mail et retire l’ancien lien, rien d’autre', async () => {
    expect(await envoyer({ customerId: ID, email: ' Marie@Exemple.fr ' })).toBe(200)
    expect(etat.ecrit).toEqual({ email: 'marie@exemple.fr', shopify_customer_id: null })
  })

  it('cagnotte ouverte : la fiche de caisse est gardée, les achats en boutique comptent toujours', async () => {
    etat.ouverte = true
    await envoyer({ customerId: ID, email: 'a@exemple.fr' })
    expect(etat.ecrit).toEqual({ email: 'a@exemple.fr', shopify_customer_id: null, shopify_caisse_id: 'gid://shopify/Customer/42', bon_max_cents: -1 })
    etat.avant = { shopify_customer_id: 'gid://shopify/Customer/9', shopify_caisse_id: 'gid://shopify/Customer/42' }
    await envoyer({ customerId: ID, email: 'a@exemple.fr' })
    expect(etat.ecrit).toMatchObject({ shopify_caisse_id: 'gid://shopify/Customer/42' })
  })

  it('e-mail invalide, cagnotte inconnue, e-mail déjà utilisé', async () => {
    expect(await envoyer({ customerId: ID, email: 'pas un e-mail' })).toBe(400)
    etat.reponse = { data: [], error: null }
    expect(await envoyer({ customerId: ID, email: 'a@exemple.fr' })).toBe(404)
    etat.reponse = { data: null, error: { code: '23505', message: '' } }
    expect(await envoyer({ customerId: ID, email: 'a@exemple.fr' })).toBe(409)
  })
})
