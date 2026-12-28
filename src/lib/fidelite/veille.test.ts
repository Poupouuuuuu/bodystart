import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ admin: vi.fn() }))
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch: m.admin }))
import { GET } from '@/app/api/fidelite/veille/route'
import { ventesManquantes } from './veille'

const MAINTENANT = new Date('2026-12-24T14:30:00Z')
const vente = (n: number, processedAt: string, o: object = {}) => ({
  id: `gid://shopify/Order/${n}`, name: `#${n}`, processedAt, test: false, cancelledAt: null, displayFinancialStatus: 'PAID', customer: null, ...o,
})
const base = (connues: string[], error: { message: string } | null = null) =>
  ({ from: () => ({ select: () => ({ in: async (_: string, refs: string[]) => ({ data: refs.filter((r) => connues.includes(r)).map((order_ref) => ({ order_ref })), error }) }) }) }) as unknown as SupabaseClient
const B = 'https://bodystart-nutrition.fr/api'
const PAIEMENT = { topic: 'ORDERS_PAID', uri: `${B}/loyalty/shopify-webhook` }
const MAJ = { topic: 'ORDERS_UPDATED', uri: `${B}/loyalty/shopify-webhook-refund` }
const PRODUIT = { topic: 'PRODUCTS_UPDATE', uri: `${B}/indexnow/webhook` }
const STOCK = { topic: 'INVENTORY_LEVELS_UPDATE', uri: `${B}/stock-alert/webhook` }

/** Fausse boutique : ses alertes, ses ventes, et ce que le site y écrit. */
let alertes: { topic: string; uri: string }[]
let refusCreation: string | null
const appels = (nom: string) => m.admin.mock.calls.filter((c) => (c[0] as string).includes(nom))
const ecrit = () => JSON.parse(appels('VentesManquantes')[0][1].m[0].value)
const shopify = (nodes: object[]) =>
  m.admin.mockImplementation(async (q: string, v: { topic: string; alerte: { uri: string } }) => {
    if (q.includes('AlertesDuSite')) return { webhookSubscriptions: { nodes: [...alertes] } }
    if (q.includes('webhookSubscriptionCreate')) {
      if (refusCreation) return { webhookSubscriptionCreate: { webhookSubscription: null, userErrors: [{ message: refusCreation }] } }
      alertes.push({ topic: v.topic, uri: v.alerte.uri })
      return { webhookSubscriptionCreate: { webhookSubscription: { id: 'gid://shopify/WebhookSubscription/1' }, userErrors: [] } }
    }
    if (q.includes('VentesRecentes')) return { shop: { id: 'gid://shopify/Shop/1' }, orders: { nodes } }
    if (q.includes('metafieldsSet')) return { metafieldsSet: { userErrors: [] } }
    throw new Error('appel inattendu')
  })

beforeEach(() => {
  m.admin.mockReset()
  alertes = [PAIEMENT, MAJ, PRODUIT, STOCK]
  refusCreation = null
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://bodystart-nutrition.fr')
})
afterEach(() => vi.unstubAllEnvs())

describe('alertes de vente', () => {
  it('le cas du 24/12 : les deux manquent, elles sont recréées telles qu’en juin, les autres restent', async () => {
    alertes = [PRODUIT, STOCK]
    shopify([])
    const r = await ventesManquantes(base([]), MAINTENANT)
    expect(r.alertes).toEqual({ paiement: 'recréée', maj: 'recréée', produit: 'présente', autres: ['INVENTORY_LEVELS_UPDATE /api/stock-alert/webhook'] })
    expect(appels('webhookSubscriptionCreate').map((c) => c[1])).toEqual([
      { topic: 'ORDERS_PAID', alerte: { uri: PAIEMENT.uri, format: 'JSON' } },
      { topic: 'ORDERS_UPDATED', alerte: { uri: MAJ.uri, format: 'JSON' } },
    ])
    expect(alertes).toEqual([PRODUIT, STOCK, PAIEMENT, MAJ])
    // Une heure après : rien à refaire.
    m.admin.mockClear()
    expect((await ventesManquantes(base([]), MAINTENANT)).alertes).toMatchObject({ paiement: 'présente', maj: 'présente' })
    expect(appels('webhookSubscriptionCreate')).toHaveLength(0)
  })

  it('« Mise à jour de produit » : créée si elle manque ; refusée par Shopify, elle est notée sans alerter', async () => {
    alertes = [PAIEMENT, MAJ, STOCK]
    shopify([])
    expect((await ventesManquantes(base([]), MAINTENANT)).alertes).toMatchObject({ produit: 'recréée' })
    expect(appels('webhookSubscriptionCreate').map((c) => c[1])).toEqual([{ topic: 'PRODUCTS_UPDATE', alerte: { uri: PRODUIT.uri, format: 'JSON' } }])
    alertes = [PAIEMENT, MAJ, STOCK]
    refusCreation = 'droit manquant'
    const r = await ventesManquantes(base([]), MAINTENANT)
    expect(r.alertes).toMatchObject({ paiement: 'présente', maj: 'présente', produit: 'impossible : droit manquant' })
    expect(r.etat).toBe('ok')
  })

  it('une seule manque : une seule est créée', async () => {
    alertes = [PAIEMENT, PRODUIT]
    shopify([])
    expect((await ventesManquantes(base([]), MAINTENANT)).alertes).toMatchObject({ paiement: 'présente', maj: 'recréée' })
    expect(appels('webhookSubscriptionCreate')).toHaveLength(1)
  })

  it('Shopify refuse, ou la lecture échoue : ALERTE, et les ventes sont comparées quand même', async () => {
    alertes = []
    refusCreation = 'droit manquant'
    shopify([vente(2409, '2026-12-23T20:05:58Z')])
    expect(await ventesManquantes(base(['2409']), MAINTENANT)).toMatchObject({ verifiees: 1, alertes: { paiement: 'impossible : droit manquant' } })
    expect(ecrit().etat).toMatch(/^ALERTE : les alertes de vente/)
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    m.admin.mockClear()
    expect((await ventesManquantes(base(['2409']), MAINTENANT)).alertes).toBe('impossible : adresse du site absente')
    expect(appels('webhookSubscriptionCreate')).toHaveLength(0)
  })
})

describe('ventes jamais reçues', () => {
  it('le cas du 24/12 : la vente de 12 h 45 manque, celle de la veille est connue', async () => {
    shopify([vente(2412, '2026-12-24T13:46:54Z'), vente(2410, '2026-12-24T11:45:07Z', { customer: { id: 'gid://shopify/Customer/1' } }), vente(2409, '2026-12-23T20:05:58Z')])
    const r = await ventesManquantes(base(['2409']), MAINTENANT)
    expect(r).toMatchObject({ verifiees: 2, manquantes: [{ vente: '#2410', heure: '2026-12-24T11:45:07Z', client: true }] })
    expect(ecrit().etat).toMatch(/^ALERTE : 1 vente\(s\) avec client .* pour la créditer\.$/)
    expect(appels('VentesManquantes')[0][1].m[0]).toMatchObject({ namespace: 'bodystart', key: 'cagnotte_ventes_manquantes', type: 'json' })
    expect(JSON.stringify(ecrit())).not.toContain('Customer')
  })

  it('vente sans client puis vente plus récente arrivée (#2411) : « ok », seulement citée', async () => {
    const perdue = vente(2411, '2026-12-24T11:46:54Z')
    // La plus récente a moins de 2 heures : elle prouve quand même que les alertes arrivent.
    shopify([vente(2412, '2026-12-24T14:20:56Z', { customer: { id: 'gid://shopify/Customer/1' } }), perdue])
    expect(await ventesManquantes(base(['2412']), MAINTENANT)).toMatchObject({ etat: 'ok', verifiees: 1, manquantes: [], sansSuite: ['#2411'] })
  })

  it('sans client, et rien de plus récent n’est arrivé : ALERTE, rien à créditer', async () => {
    const perdue = vente(2411, '2026-12-24T11:46:54Z')
    // Ni une vente plus ancienne reçue, ni une plus récente perdue aussi, ne rassurent.
    shopify([vente(2412, '2026-12-24T14:20:56Z'), perdue, vente(2409, '2026-12-23T20:05:58Z')])
    const r = await ventesManquantes(base(['2409']), MAINTENANT)
    expect(r).toMatchObject({ manquantes: [{ vente: '#2411', client: false }], sansSuite: [] })
    expect(r.etat).toMatch(/^ALERTE : 1 vente\(s\) sans client .*Rien à créditer, mais prévenir Gestion/)
    expect(r.etat).not.toMatch(/ajouter une note/)
  })

  it('avec client : toujours une ALERTE, même si une vente plus récente est arrivée', async () => {
    shopify([vente(2412, '2026-12-24T12:20:56Z'), vente(2411, '2026-12-24T11:46:54Z'), vente(2410, '2026-12-24T11:45:07Z', { customer: { id: 'gid://shopify/Customer/1' } })])
    const r = await ventesManquantes(base(['2412']), MAINTENANT)
    expect(r).toMatchObject({ manquantes: [{ vente: '#2410', client: true }], sansSuite: ['#2411'] })
    expect(r.etat).toMatch(/avec client/)
    expect(r.etat).not.toMatch(/sans client/)
  })

  it('tout est arrivé : « ok », et l’heure du contrôle est écrite quand même', async () => {
    shopify([vente(2409, '2026-12-23T20:05:58Z')])
    await ventesManquantes(base(['2409']), MAINTENANT)
    expect(ecrit()).toMatchObject({ le: MAINTENANT.toISOString(), etat: 'ok', verifiees: 1, manquantes: [] })
  })

  it('ni essai, ni annulée, ni impayée, ni d’avant l’ouverture', async () => {
    shopify([
      vente(1, '2026-12-24T10:00:00Z', { test: true }),
      vente(2, '2026-12-24T10:00:00Z', { cancelledAt: '2026-12-24T10:05:00Z' }),
      vente(3, '2026-12-24T10:00:00Z', { displayFinancialStatus: 'PENDING' }),
      vente(4, '2026-12-23T10:30:54Z'),
    ])
    expect(await ventesManquantes(base([]), MAINTENANT)).toMatchObject({ etat: 'ok', verifiees: 0 })
    expect(appels('VentesRecentes')[0][1].q).toBe("created_at:>='2026-12-23T10:58:00.000Z'")
  })

  it('base illisible : erreur, jamais un faux « ok »', async () => {
    shopify([vente(2410, '2026-12-24T11:45:07Z')])
    await expect(ventesManquantes(base([], { message: 'panne' }), MAINTENANT)).rejects.toThrow('panne')
    expect(appels('metafieldsSet')).toHaveLength(0)
  })

  it('sans le secret du cron : 401', async () => {
    vi.stubEnv('CRON_SECRET', 'x'.repeat(40))
    expect((await GET(new Request('http://localhost/api/fidelite/veille'))).status).toBe(401)
  })
})

it('aucun code du site ne supprime une alerte Shopify, un seul fichier en crée (24/12/2026)', () => {
  const fichiers = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? fichiers(join(d, f)) : [join(d, f)]))
  const avec = (r: RegExp) => fichiers('src').filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f) && r.test(readFileSync(f, 'utf8')))
  expect(avec(/webhookSubscription(Delete|Update)/)).toEqual([])
  expect(avec(/webhookSubscriptionCreate/)).toEqual([join('src', 'lib', 'fidelite', 'alertes-vente.ts')])
})
