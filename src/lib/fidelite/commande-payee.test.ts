import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ ouvrir: vi.fn(), adherer: vi.fn(), crediter: vi.fn(), bon: vi.fn(), etiquettes: vi.fn(), diamant: vi.fn(), creer: vi.fn() }))
vi.mock('./moteur', async (vrai) => ({ ...(await vrai<typeof import('./moteur')>()), ouvrir: m.ouvrir, adherer: m.adherer, crediterAchat: m.crediter, utiliserBon: m.bon }))
vi.mock('./bons', () => ({ synchroniserBons: m.etiquettes, synchroniserDiamant: m.diamant }))
vi.mock('@/lib/loyalty/upsert-customer', () => ({ createLoyaltyCustomer: m.creer }))
import { alertePerdue, codeParrain, rattrapable, rattraperCommande, traiterCommandePayee, type CommandeModifiee, type CommandePayee } from './commande-payee'
import { ErreurCagnotte } from './moteur'

type Fiche = { id: string; shopify_customer_id: string | null; shopify_caisse_id?: string | null; phone?: string; email?: string }
const trace = vi.fn(async (..._: unknown[]) => ({ error: null }))
const relie = vi.fn()
const base = (fiches: Fiche[] = [], issue: string | null = null) =>
  ({
    from: (table: string) =>
      table === 'loyalty_order_outcomes'
        ? { upsert: trace, select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: issue && { outcome: issue }, error: null }) }) }) }
        : {
            select: () => ({
              in: (col: keyof Fiche, v: string[]) => ({ limit: () => ({ maybeSingle: async () => ({ data: fiches.find((f) => v.includes(String(f[col]))) ?? null, error: null }) }) }),
            }),
            update: (o: object) => ({ eq: () => ({ is: async () => (relie(o), { error: null }) }) }),
          },
  }) as unknown as SupabaseClient

const commande = (o: Partial<CommandePayee> = {}) =>
  ({
    id: 77, source_name: 'web', processed_at: '2027-03-01T10:00:00Z', subtotal_price: '55.00',
    customer: { id: 42, phone: '0612345678', email: 'A@exemple.fr', first_name: 'Ana' },
    line_items: [{ price: '60.00', quantity: 1, discount_allocations: [{ amount: '5.00' }] }],
    discount_codes: [], ...o,
  }) as CommandePayee
const membre: Fiche = { id: 'c1', shopify_customer_id: 'gid://shopify/Customer/42' }

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset()
  m.crediter.mockResolvedValue({ credite: true, gainCents: 165, parrainId: null })
  trace.mockClear()
  relie.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('commande payée', () => {
  it('membre : crédité sur le payé après remises, étiquettes mises à jour avec son parrain', async () => {
    m.crediter.mockResolvedValue({ credite: true, gainCents: 165, parrainId: 'p1' })
    const r = await traiterCommandePayee(base([membre]), commande())
    expect(r).toMatchObject({ issue: 'credite', customerId: 'c1', baseCents: 5500, gainCents: 165, bonCents: 0 })
    expect(m.etiquettes).toHaveBeenCalledWith(expect.anything(), ['c1', 'p1'])
    expect(m.diamant).toHaveBeenCalledWith(expect.anything(), ['c1'])
    expect(m.ouvrir).toHaveBeenCalled()
    expect(m.adherer).not.toHaveBeenCalled()
  })

  it('vente d’essai, cagnotte fermée : l’ouverture n’est pas déclenchée', async () => {
    expect((await traiterCommandePayee(base([membre]), commande(), undefined, true)).issue).toBe('credite')
    expect(m.ouvrir).not.toHaveBeenCalled()
  })

  it('bon : débité avant le gain, au montant vraiment déduit', async () => {
    const r = await traiterCommandePayee(base([membre]), commande({ discount_codes: [{ code: 'bon5', amount: '5.00' }] }))
    expect(m.bon).toHaveBeenCalledWith(expect.anything(), { customerId: 'c1', orderRef: '77', cents: 500, canal: 'online' })
    expect(m.bon.mock.invocationCallOrder[0]).toBeLessThan(m.crediter.mock.invocationCallOrder[0])
    expect(r.bonCents).toBe(500)
    await traiterCommandePayee(base([membre]), commande({ discount_codes: [{ code: 'BON20', amount: '12.40' }] }))
    expect(m.bon.mock.calls[1][1].cents).toBe(1240)
  })

  it('bon sans fiche : rien débité à un autre, une alerte', async () => {
    const r = await traiterCommandePayee(base([]), commande({ discount_codes: [{ code: 'BON5', amount: '5.00' }] }))
    expect(r.issue).toBe('client_inconnu')
    expect(m.bon).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalled()
  })
})

describe('page /caisse : cagnotte trouvée par le numéro', () => {
  const sansClient = commande({ source_name: 'pos', customer: null })
  it('créditée à ce membre, bonus à part, à la place de « sans client »', async () => {
    m.crediter.mockResolvedValue({ credite: true, gainCents: 165, bonusCents: 300, parrainageCents: 0, parrainId: null })
    expect(await traiterCommandePayee(base([], 'pos_no_customer'), sansClient, undefined, false, true, 'c9')).toMatchObject({ issue: 'credite', customerId: 'c9', gainCents: 165, bonusCents: 300 })
    expect(trace.mock.calls[0][0]).toMatchObject({ order_ref: '77', outcome: 'credited', customer_id: 'c9' })
    expect(trace.mock.calls[0][1]).toMatchObject({ ignoreDuplicates: false })
  })

  it('client ajouté ensuite à la vente dans Shopify : pas de second crédit', async () => {
    expect(await rattraperCommande(base([membre], 'credited'), { ...commande({ source_name: 'pos', processed_at: new Date().toISOString() }), financial_status: 'paid' })).toBeNull()
    expect(m.crediter).not.toHaveBeenCalled()
  })

  it('cagnotte bloquée : la vente reste « sans client », l’équipe peut encore la rattacher', async () => {
    m.crediter.mockResolvedValue({ credite: false, raison: 'carte_bloquee' })
    expect((await traiterCommandePayee(base(), sansClient, undefined, false, true, 'c9')).issue).toBe('carte_bloquee')
    expect(trace).not.toHaveBeenCalled()
  })
})

describe('à qui est l’achat', () => {
  it('en ligne, le téléphone ne désigne jamais une autre fiche', async () => {
    const r = await traiterCommandePayee(base([{ id: 'x', shopify_customer_id: null, phone: '+33612345678' }]), commande())
    expect(r.issue).toBe('client_inconnu')
    expect(m.creer).not.toHaveBeenCalled()
  })

  it('fiche libre au même e-mail : reliée ; déjà reliée à un autre compte : jamais', async () => {
    expect((await traiterCommandePayee(base([{ id: 'l', shopify_customer_id: null, email: 'a@exemple.fr' }]), commande())).customerId).toBe('l')
    expect(relie).toHaveBeenCalledWith({ shopify_customer_id: 'gid://shopify/Customer/42', bon_max_cents: -1 })
    expect((await traiterCommandePayee(base([{ id: 'a', shopify_customer_id: '9', email: 'a@exemple.fr' }]), commande())).customerId).toBeNull()
  })

  it('en caisse : le client qui donne son numéro devient membre', async () => {
    m.creer.mockResolvedValue({ id: 'neuf' })
    const r = await traiterCommandePayee(base([]), commande({ source_name: 'pos' }))
    expect(m.creer).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ phone: '+33612345678', firstName: 'Ana', source: 'in_store', shopifyCustomerId: 'gid://shopify/Customer/42' }))
    // Preuve de l'accord : la vente où le numéro a été donné.
    expect(m.adherer).toHaveBeenCalledWith(expect.anything(), 'neuf', 'boutique', { le: new Date('2027-03-01T10:00:00Z'), ref: '77' })
    expect(r.issue).toBe('credite')
  })

  it('en caisse, cagnotte née d’un compte en ligne : le numéro la retrouve et relie la fiche de caisse', async () => {
    const enLigne = { id: 'web', shopify_customer_id: 'gid://shopify/Customer/9', phone: '+33612345678' }
    expect((await traiterCommandePayee(base([enLigne]), commande({ source_name: 'pos' }))).customerId).toBe('web')
    expect(relie).toHaveBeenCalledWith({ shopify_caisse_id: 'gid://shopify/Customer/42', bon_max_cents: -1 })
    expect(m.creer).not.toHaveBeenCalled()
    relie.mockClear()
    expect((await traiterCommandePayee(base([{ ...enLigne, shopify_caisse_id: 'gid://shopify/Customer/42' }]), commande({ customer: { id: 42 } }))).customerId).toBe('web')
    expect(relie).not.toHaveBeenCalled()
  })

  it('en caisse, Shopify ne transmet que l’identifiant (forfait Basic) : la fiche devient membre, sans numéro', async () => {
    m.creer.mockResolvedValue({ id: 'n2' })
    const r = await traiterCommandePayee(base([]), commande({ source_name: 'pos', customer: { id: 42 } }))
    expect(r).toMatchObject({ issue: 'credite', customerId: 'n2' })
    expect(m.creer).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ phone: 'fiche:42', shopifyCustomerId: 'gid://shopify/Customer/42', firstName: '', email: null }))
  })

  it('en caisse sans client, ou en ligne sans cagnotte : rien', async () => {
    expect((await traiterCommandePayee(base([]), commande({ source_name: 'pos', customer: null }))).issue).toBe('caisse_sans_client')
    expect((await traiterCommandePayee(base([]), commande({ customer: { id: 42 } }))).issue).toBe('client_inconnu')
    expect(m.creer).not.toHaveBeenCalled()
  })
})

describe('code parrain', () => {
  it('seulement l’ancien code BS- utilisé comme remise', () => {
    expect(codeParrain(commande({ discount_codes: [{ code: ' bs-abcde ' }] }))).toBe('BS-ABCDE')
    expect(codeParrain(commande({ discount_codes: [{ code: 'BON5' }, { code: 'BS-1234567' }] }))).toBeNull()
  })
})

describe('erreurs et rejeux', () => {
  it('client anonymisé : tracé ; toute autre erreur remonte pour que Shopify réessaie', async () => {
    m.crediter.mockRejectedValue(new ErreurCagnotte('client_anonymise', 'x'))
    expect((await traiterCommandePayee(base([membre]), commande())).issue).toBe('client_anonymise')
    m.crediter.mockRejectedValue(new Error('base perdue'))
    await expect(traiterCommandePayee(base([membre]), commande())).rejects.toThrow('base perdue')
  })

  it('déjà traitée : rien de plus au suivi', async () => {
    m.crediter.mockResolvedValue({ credite: false, raison: 'deja_traite' })
    expect((await traiterCommandePayee(base([membre]), commande())).issue).toBe('deja_traite')
    expect(trace).not.toHaveBeenCalled()
  })
})

describe('client associé après la vente', () => {
  const hier = () => new Date(Date.now() - 864e5).toISOString()
  const vente = (o: Partial<CommandeModifiee> = {}) => ({ ...commande({ source_name: 'pos' }), processed_at: hier(), financial_status: 'paid', ...o }) as CommandeModifiee

  it('vente sans client complétée dans les 30 jours : créditée à la date de la vente, l’issue est remplacée', async () => {
    const v = vente()
    expect((await rattraperCommande(base([membre], 'pos_no_customer'), v))?.issue).toBe('credite')
    expect(m.crediter.mock.calls[0][1].le).toEqual(new Date(v.processed_at!))
    expect(trace.mock.calls[0][1]).toEqual({ onConflict: 'order_ref', ignoreDuplicates: false })
  })

  it('jamais deux fois, ni une vente d’avant l’ouverture', async () => {
    for (const issue of ['credited', 'anonymized', 'card_blocked']) expect(await rattraperCommande(base([membre], issue), vente())).toBeNull()
    vi.useFakeTimers({ now: new Date('2026-12-24T15:00:00Z') })
    expect(await rattraperCommande(base([membre], null), vente({ processed_at: '2026-12-23T10:57:59Z' }))).toBeNull()
    vi.useRealTimers()
    expect(m.crediter).not.toHaveBeenCalled()
  })

  it('alerte « paiement » perdue : la vente jamais vue est créditée à sa date, dès 10 minutes', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-24T15:00:00Z') })
    const v = vente({ processed_at: '2026-12-24T11:45:07Z' })
    expect((await rattraperCommande(base([membre], null), v))?.issue).toBe('credite')
    expect(m.crediter.mock.calls[0][1]).toMatchObject({ le: new Date('2026-12-24T11:45:07Z'), sansParrainage: false })
    // Les deux alertes arrivent ensemble : « paiement » garde la main.
    expect(await rattraperCommande(base([membre], null), vente({ processed_at: '2026-12-24T14:51:00Z' }))).toBeNull()
    expect(alertePerdue(vente({ processed_at: '2026-12-24T14:50:00Z' }))).toBe(true)
    expect(await rattraperCommande(base([membre], null), { ...v, customer: null })).toBeNull()
    vi.useRealTimers()
  })

  it('essai, cagnotte fermée : la vente partie dans l’ancien moteur est reprise', async () => {
    expect((await rattraperCommande(base([membre]), vente(), true))?.issue).toBe('credite')
    expect(m.ouvrir).not.toHaveBeenCalled()
  })

  it('sans client, non payée, remboursée, annulée ou trop vieille : rien', () => {
    expect(rattrapable(vente())).toBe(true)
    expect(rattrapable(vente({ financial_status: 'partially_refunded' }))).toBe(true)
    const vieille = new Date(Date.now() - 31 * 864e5).toISOString()
    for (const o of [{ customer: null }, { financial_status: 'pending' }, { financial_status: 'refunded' }, { cancelled_at: hier() }, { processed_at: vieille }, { processed_at: null }])
      expect(rattrapable(vente(o)), JSON.stringify(o)).toBe(false)
  })
})
