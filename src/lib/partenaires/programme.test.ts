import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ creer: vi.fn(), basculer: vi.fn(), envoyer: vi.fn(), ouvert: true }))
vi.mock('./codes-shopify', () => ({ creerCode: m.creer, basculerCode: m.basculer, codeLibre: vi.fn(async () => true) }))
vi.mock('./emails', async (reel) => ({ ...(await reel<typeof import('./emails')>()), envoyer: m.envoyer }))
vi.mock('./ouverture', () => ({ get PARTENAIRES_OUVERTS() { return m.ouvert } }))
vi.mock('@/lib/fidelite/bons', () => ({ synchroniserBons: vi.fn(async () => 0) }))
vi.mock('@/lib/fidelite/transactions-commande', () => ({ lireTransactionsCommande: vi.fn(async () => []) }))
import { texteAccord } from './accord'
import { accepter, coordonneesADemander, exportAnnuel, refuser, valider } from './programme'
import { crediterVente, reprendreVente } from './ventes'

const FICHE = { id: 'p1', statut: 'valide', prenom: 'Test', email: 't@exemple.invalid', code: 'CLUB', taux_min_bp: 500, correction_cents: 0, customer_id: null, shopify_discount_id: null }
/** Base de poche : `lignes` par table, `rpc` par fonction. */
function base(lignes: Record<string, unknown>, rpc: Record<string, unknown> = {}) {
  const appels: [string, Record<string, unknown>][] = []
  const client = {
    from: (t: string) => {
      const r: Record<string, unknown> = {}
      for (const f of ['select', 'eq', 'in', 'limit', 'update', 'insert', 'delete']) r[f] = () => r
      r.maybeSingle = async () => ({ data: lignes[t] ?? null, error: null })
      r.then = (ok: (v: unknown) => unknown) => ok({ data: [{ id: 'p1', prenom: 'Test', email: 't@exemple.invalid' }], error: null })
      return r
    },
    rpc: async (f: string, a: Record<string, unknown>) => (appels.push([f, a]), rpc[f] instanceof Error ? { data: null, error: rpc[f] } : { data: rpc[f], error: null }),
  }
  return { client: client as never, appels }
}
const champs = { nom: 'Club Test', adresse: '1 rue des Essais', pays: 'France', siret: null }

beforeEach(() => {
  m.ouvert = true
  m.creer.mockReset().mockResolvedValue({ id: 'gid://d/1' })
  m.basculer.mockReset().mockResolvedValue(undefined)
  m.envoyer.mockReset().mockResolvedValue(true)
})

describe('accord accepté', () => {
  it('la preuve part en base avec le code, puis par e-mail', async () => {
    const { client, appels } = base({ partenaires: FICHE }, { partenaire_activer: { active: true } })
    await accepter(client, { email: 'T@exemple.invalid', customerId: 'c1' }, champs)
    expect(appels[0][1]).toMatchObject({ p_customer_id: 'c1', p_discount_id: 'gid://d/1', p_version: 1, p_champs: champs, p_email: 't@exemple.invalid' })
    expect(m.envoyer.mock.calls[0][0].text).toContain(appels[0][1].p_texte as string)
    expect(m.basculer).not.toHaveBeenCalled()
  })
  it('base en panne : le code est coupé et rien n’est envoyé', async () => {
    const { client } = base({ partenaires: FICHE }, { partenaire_activer: new Error('panne') })
    await expect(accepter(client, { email: FICHE.email, customerId: 'c1' }, champs)).rejects.toThrow('activation')
    expect(m.basculer).toHaveBeenCalledWith('gid://d/1', false)
    expect(m.envoyer).not.toHaveBeenCalled()
  })
  it('sans cagnotte, ou code pris entre-temps : refusé, rien d’activé', async () => {
    const { client, appels } = base({ partenaires: FICHE })
    await expect(accepter(client, { email: FICHE.email, customerId: null }, champs)).rejects.toThrow('cagnotte')
    expect(m.creer).not.toHaveBeenCalled()
    m.creer.mockResolvedValue({ pris: true })
    await expect(accepter(client, { email: FICHE.email, customerId: 'c1' }, champs)).rejects.toThrow('code_pris')
    expect(appels).toEqual([])
  })
})

it('validation : dit si l’e-mail n’est pas parti', async () => {
  m.envoyer.mockResolvedValue(false)
  expect(await valider(base({ partenaires: { ...FICHE, statut: 'demande' } }).client, 'p1', 'CLUBX')).toBe(false)
  expect(m.envoyer.mock.calls[0][0].subject).toBe('Ton code BodyStart est prêt : CLUBX')
  await expect(valider(base({ partenaires: FICHE }).client, 'p1', 'CLUB10')).rejects.toThrow('code_refuse')
})

it('refus : la personne est prévenue, et l’équipe sait si l’e-mail n’est pas parti', async () => {
  expect(await refuser(base({}).client, 'p1')).toBe(true)
  expect(m.envoyer.mock.calls[0][0]).toMatchObject({ to: 't@exemple.invalid', subject: 'Ta demande de partenariat BodyStart' })
  m.envoyer.mockResolvedValue(false)
  expect(await refuser(base({}).client, 'p1')).toBe(false)
})

describe('vente avec un code partenaire', () => {
  const commande = (o: object = {}) => ({
    id: 7, source_name: 'pos', processed_at: '2027-01-10T11:00:00Z', subtotal_price: '57.00', discount_codes: [{ code: 'club', amount: '3.00' }], customer: { id: 9 },
    line_items: [{ id: 1, price: '60.00', quantity: 1, discount_allocations: [{ amount: '3.00' }] }, { id: 2, price: '50.00', quantity: 1, gift_card: true, discount_allocations: [] }], ...o,
  }) as never
  const tables = { partenaires: { id: 'p1', customer_id: 'c1' }, loyalty_customers: { shopify_customer_id: 'gid://shopify/Customer/5', shopify_caisse_id: '6' } }

  it('payé après remise, sans la carte cadeau', async () => {
    const { client, appels } = base(tables, { partenaire_crediter: { credite: true, taux_bp: 500, commission_cents: 285 } })
    expect(await crediterVente(client, commande())).toEqual({ issue: 'creditee', commissionCents: 285, tauxBp: 500 })
    expect(appels).toEqual([['partenaire_crediter', { p_partenaire_id: 'p1', p_order_ref: '7', p_base_cents: 5700, p_le: '2027-01-10T11:00:00.000Z', p_canal: 'in_store' }]])
  })
  it('son propre achat, sur son compte ou sa fiche de caisse : rien', async () => {
    const { client, appels } = base(tables)
    for (const id of [5, 6]) expect(await crediterVente(client, commande({ customer: { id } }))).toEqual({ issue: 'propre_achat' })
    expect(appels).toEqual([])
  })
  it('programme fermé : la base n’est jamais lue', async () => {
    m.ouvert = false
    const interdit = new Proxy({}, { get: () => { throw new Error('base lue') } }) as never
    expect(await crediterVente(interdit, commande())).toEqual({ issue: 'ferme' })
    expect(await reprendreVente(interdit, commande())).toBe(0)
  })
})

it('export : une formule saisie par un partenaire reste du texte', async () => {
  const ligne = { code: 'CLUB', nom: '=1+1', adresse: 'rue "A"', pays: 'France', siret: null, ventes: 2, credite_cents: 1095, utilise_cents: 500 }
  expect(await exportAnnuel(base({}, { partenaire_export: [ligne] }).client, 2027)).toContain(`2027;CLUB;"'=1+1";"rue ""A""";"France";"";2;10,95;5,00`)
})

it('accord sans adresse ni entreprise : le texte reste juste, sans trou', () => {
  const texte = texteAccord({ nom: 'Alex Exemple', adresse: null, pays: 'France', siret: null, email: 'a@exemple.invalid', code: 'ALEX' }, new Date('2027-01-05T10:00:00Z'))
  expect(texte).toContain('- Alex Exemple, a@exemple.invalid, résidence fiscale : France. Le Partenaire')
  expect(texte).not.toMatch(/null|undefined|SIRET|, ,/)
})

it('coordonnées à demander : plus de 200 € dans l’année et pas d’adresse, sur chaque code de la personne', async () => {
  const l = (code: string, credite_cents: number, adresse: string | null = null) => ({ code, credite_cents, adresse })
  const { client, appels } = base({}, { partenaire_export: [l('A', 20_000), l('B + C', 20_001), l('D', 90_000, '1 rue des Essais')] })
  expect(await coordonneesADemander(client, 2027)).toEqual(['B', 'C'])
  expect(appels).toEqual([['partenaire_export', { p_annee: 2027 }]])
})
