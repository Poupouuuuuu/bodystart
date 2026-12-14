import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

const { crediterAchat } = vi.hoisted(() => ({ crediterAchat: vi.fn() }))
vi.mock('./moteur', async (original) => ({ ...(await original<typeof import('./moteur')>()), crediterAchat }))

import { ErreurCagnotte } from './moteur'
import { traiterCommandePayee, type CommandePayee } from './commande-payee'

type Appel = { table: string; methode: string; args: unknown[] }

/** Faux client : loyalty_customers trouvé par téléphone ou par id Shopify, suivi enregistré. */
function fauxClient(o: { parTelephone?: string | null; parIdShopify?: string | null; erreur?: string } = {}) {
  const appels: Appel[] = []
  const from = vi.fn((table: string) => {
    const filtres: Appel[] = []
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const q: any = {}
    for (const m of ['select', 'eq', 'in', 'limit', 'maybeSingle', 'upsert']) {
      q[m] = vi.fn((...args: unknown[]) => {
        const a = { table, methode: m, args }
        appels.push(a)
        filtres.push(a)
        return q
      })
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    q.then = (res: any, rej: any) => {
      let data: unknown = null
      if (table === 'loyalty_customers') {
        const parTel = filtres.some((f) => f.methode === 'eq' && f.args[0] === 'phone')
        const id = parTel ? o.parTelephone : o.parIdShopify
        data = id ? { id } : null
      }
      return Promise.resolve({ data, error: o.erreur ? { message: o.erreur } : null }).then(res, rej)
    }
    return q
  })
  return { client: { from } as unknown as SupabaseClient, appels }
}

const suivi = (appels: Appel[]) => appels.filter((a) => a.table === 'loyalty_order_outcomes' && a.methode === 'upsert')

const commande = (extra: Partial<CommandePayee> = {}): CommandePayee => ({
  id: 6123456789,
  source_name: 'web',
  processed_at: '2027-02-10T15:30:00+01:00',
  customer: { id: 777, phone: '+33612345678' },
  line_items: [{ price: '50.00', quantity: 1, discount_allocations: [{ amount: '10.00' }] }],
  subtotal_price: '40.00',
  payment_gateway_names: ['shopify_payments'],
  discount_codes: [{ code: 'BS-AB2CD', amount: '10.00' }, { code: ' NOEL10 ' }],
  ...extra,
})

const CREDITE = {
  credite: true,
  tauxBp: 300,
  gainCents: 120,
  finDeValidite: '2027-12-31T23:00:00Z',
  premierAchat: true,
  bonusDebloqueCents: 300,
  parrainageFilleulCents: 0,
  parrainageParrainCents: 500,
  remiseBsEue: true,
  parrainId: 'p1',
  soldeCents: 420,
  detteCents: 0,
}

beforeEach(() => {
  crediterAchat.mockReset().mockResolvedValue(CREDITE)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('traiterCommandePayee', () => {
  it('vente en caisse sans client rattaché : rien de crédité, tracé', async () => {
    const { client, appels } = fauxClient({ parTelephone: 'c1' })
    const r = await traiterCommandePayee(client, commande({ source_name: 'pos', customer: null }))
    expect(r).toEqual({ issue: 'caisse_sans_client', orderRef: '6123456789', canal: 'in_store', customerId: null, baseCents: null, gainCents: null })
    expect(crediterAchat).not.toHaveBeenCalled()
    expect(appels.some((a) => a.table === 'loyalty_customers')).toBe(false)
    expect(suivi(appels)[0].args).toEqual([
      { order_ref: '6123456789', channel: 'in_store', outcome: 'pos_no_customer', customer_id: null, base_cents: null, earned_cents: null },
      { onConflict: 'order_ref', ignoreDuplicates: true },
    ])
  })

  it('en ligne, client trouvé par téléphone : crédit sur la base CGV 12.2, avec code parrain et codes de réduction', async () => {
    const { client, appels } = fauxClient({ parTelephone: 'c1' })
    const lireTransactions = vi.fn()
    const r = await traiterCommandePayee(client, commande(), { lireTransactions })
    expect(r).toEqual({ issue: 'credite', orderRef: '6123456789', canal: 'online', customerId: 'c1', baseCents: 4000, gainCents: 120 })
    expect(crediterAchat).toHaveBeenCalledWith(client, {
      customerId: 'c1',
      orderRef: '6123456789',
      canal: 'online',
      baseCents: 4000,
      le: new Date('2027-02-10T14:30:00Z'),
      codeParrain: 'BS-AB2CD',
      codesRemise: ['BS-AB2CD', 'NOEL10'],
    })
    expect(lireTransactions).not.toHaveBeenCalled()
    expect(suivi(appels)[0].args[0]).toEqual({
      order_ref: '6123456789',
      channel: 'online',
      outcome: 'credited',
      customer_id: 'c1',
      base_cents: 4000,
      earned_cents: 120,
    })
  })

  it('en caisse avec client rattaché, sans téléphone : trouvé par son id Shopify', async () => {
    const { client, appels } = fauxClient({ parIdShopify: 'c2' })
    const r = await traiterCommandePayee(client, commande({ source_name: 'pos', customer: { id: 'gid://shopify/Customer/888' }, discount_codes: [] }))
    expect(r.issue).toBe('credite')
    expect(r.canal).toBe('in_store')
    expect(r.customerId).toBe('c2')
    const recherche = appels.find((a) => a.methode === 'in')
    expect(recherche?.args).toEqual(['shopify_customer_id', ['888', 'gid://shopify/Customer/888']])
    expect(crediterAchat.mock.calls[0][1].codeParrain).toBeNull()
  })

  it('client absent du registre : rien de crédité, tracé', async () => {
    const { client, appels } = fauxClient()
    const r = await traiterCommandePayee(client, commande())
    expect(r.issue).toBe('client_inconnu')
    expect(crediterAchat).not.toHaveBeenCalled()
    expect((suivi(appels)[0].args[0] as { outcome: string }).outcome).toBe('unknown_customer')
  })

  it('client sans carte ou carte bloquée : rien de crédité, tracé avec la base', async () => {
    crediterAchat.mockResolvedValue({ credite: false, raison: 'sans_carte', tauxBp: null })
    const a = fauxClient({ parTelephone: 'c1' })
    expect((await traiterCommandePayee(a.client, commande())).issue).toBe('sans_carte')
    expect(suivi(a.appels)[0].args[0]).toMatchObject({ outcome: 'no_card', customer_id: 'c1', base_cents: 4000, earned_cents: null })

    crediterAchat.mockResolvedValue({ credite: false, raison: 'carte_bloquee', tauxBp: null })
    const b = fauxClient({ parTelephone: 'c1' })
    expect((await traiterCommandePayee(b.client, commande())).issue).toBe('carte_bloquee')
    expect(suivi(b.appels)[0].args[0]).toMatchObject({ outcome: 'card_blocked' })
  })

  it('webhook rejoué : déjà traité, rien de crédité ni de tracé en plus', async () => {
    crediterAchat.mockResolvedValue({ credite: false, raison: 'deja_traite', tauxBp: 300 })
    const { client, appels } = fauxClient({ parTelephone: 'c1' })
    expect((await traiterCommandePayee(client, commande())).issue).toBe('deja_traite')
    expect(suivi(appels)).toHaveLength(0)
  })

  it('client anonymisé : rien de crédité, tracé', async () => {
    crediterAchat.mockRejectedValue(new ErreurCagnotte('client_anonymise', 'customer_anonymized'))
    const { client, appels } = fauxClient({ parTelephone: 'c1' })
    expect((await traiterCommandePayee(client, commande())).issue).toBe('client_anonymise')
    expect((suivi(appels)[0].args[0] as { outcome: string }).outcome).toBe('anonymized')
  })

  it('payée en carte cadeau : lit les transactions et retire leur part de la base', async () => {
    const { client } = fauxClient({ parTelephone: 'c1' })
    const lireTransactions = vi.fn().mockResolvedValue([{ gateway: 'gift_card', kind: 'SALE', status: 'SUCCESS', amountSet: { shopMoney: { amount: '15.00' } } }])
    const r = await traiterCommandePayee(client, commande({ payment_gateway_names: ['gift_card', 'shopify_payments'] }), { lireTransactions })
    expect(lireTransactions).toHaveBeenCalledWith('6123456789')
    expect(r.baseCents).toBe(2500)
  })

  it('erreur de base ou de Shopify : elle remonte (le webhook répond 500, Shopify réessaie)', async () => {
    await expect(traiterCommandePayee(fauxClient({ erreur: 'timeout' }).client, commande())).rejects.toThrow(/téléphone : timeout/)
    crediterAchat.mockRejectedValue(new ErreurCagnotte('base', 'connexion perdue'))
    await expect(traiterCommandePayee(fauxClient({ parTelephone: 'c1' }).client, commande())).rejects.toThrow(/connexion perdue/)
    const lireTransactions = vi.fn().mockRejectedValue(new Error('Shopify 503'))
    await expect(
      traiterCommandePayee(fauxClient({ parTelephone: 'c1' }).client, commande({ payment_gateway_names: ['gift_card'] }), { lireTransactions })
    ).rejects.toThrow(/503/)
  })

  it('refuse une commande sans id', async () => {
    await expect(traiterCommandePayee(fauxClient().client, commande({ id: undefined }))).rejects.toThrow(/sans id/)
  })
})
