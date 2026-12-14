import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { carteDuClient, chargerCarte, debutDeLHistorique, etatDeLaCarte } from './carte'
import { REGLE_ANCIENNETE, REGLE_PALIERS } from './regles'

type Resultat = { data?: unknown; error?: { message: string } | null }

/** Chaîne supabase minimale, thenable à chaque maillon, un résultat par table. */
function fauxClient(parTable: Record<string, Resultat>) {
  const appels: Record<string, [string, unknown[]][]> = {}
  const from = vi.fn((table: string) => {
    appels[table] = []
    const resultat = parTable[table] ?? {}
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const q: any = {}
    for (const m of ['select', 'eq', 'gte', 'lte', 'maybeSingle', 'returns']) {
      q[m] = vi.fn((...args: unknown[]) => {
        appels[table].push([m, args])
        return q
      })
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    q.then = (res: any, rej: any) => Promise.resolve({ data: resultat.data ?? null, error: resultat.error ?? null }).then(res, rej)
    return q
  })
  return { client: { from } as unknown as SupabaseClient, appels }
}

const MAINTENANT = new Date('2028-02-01T12:00:00+01:00')
const LIGNE_CARTE = { card_number: 'BSC0123456789ABCDEF', status: 'active', started_at: '2027-01-15T09:00:00Z', min_rate_bp: null }

describe('debutDeLHistorique', () => {
  it('1er janvier d’il y a deux ans, 00 h à Paris', () => {
    expect(debutDeLHistorique(MAINTENANT).toISOString()).toBe('2025-12-31T23:00:00.000Z')
    // Le 31/12 à 23 h 30 UTC, on est déjà l'année suivante à Paris.
    expect(debutDeLHistorique(new Date('2027-12-31T23:30:00Z')).toISOString()).toBe('2025-12-31T23:00:00.000Z')
  })
})

describe('chargerCarte', () => {
  it('lit carte, solde et achats nets depuis le début de l’historique', async () => {
    const { client, appels } = fauxClient({
      loyalty_cards: { data: LIGNE_CARTE },
      loyalty_customers: { data: { loyalty_balance_cents: 1234, loyalty_debt_cents: 0 } },
      loyalty_purchases: { data: [{ eligible_cents: 25000, refunded_cents: 5000, purchased_at: '2027-06-01T10:00:00Z' }] },
    })
    const donnees = await chargerCarte(client, 'cust-1', MAINTENANT)
    expect(donnees).toEqual({
      carte: { numero: 'BSC0123456789ABCDEF', statut: 'active', debutLe: new Date('2027-01-15T09:00:00Z'), tauxMinimumBp: null },
      disponibleCents: 1234,
      detteCents: 0,
      achats: [{ le: new Date('2027-06-01T10:00:00Z'), montantCents: 20000 }],
    })
    expect(appels.loyalty_cards).toContainEqual(['eq', ['customer_id', 'cust-1']])
    expect(appels.loyalty_customers).toContainEqual(['eq', ['id', 'cust-1']])
    expect(appels.loyalty_purchases).toContainEqual(['gte', ['purchased_at', '2025-12-31T23:00:00.000Z']])
    expect(appels.loyalty_purchases).toContainEqual(['lte', ['purchased_at', MAINTENANT.toISOString()]])
  })

  it('null si le client n’a pas de carte', async () => {
    const { client } = fauxClient({ loyalty_customers: { data: { loyalty_balance_cents: 0 } }, loyalty_purchases: { data: [] } })
    expect(await chargerCarte(client, 'cust-1', MAINTENANT)).toBeNull()
  })

  it('erreur de base : exception explicite', async () => {
    const { client } = fauxClient({ loyalty_cards: { error: { message: 'boom' } } })
    await expect(chargerCarte(client, 'cust-1', MAINTENANT)).rejects.toThrow('[chargerCarte] boom')
  })
})

describe('état de la carte', () => {
  it('assemble numéro, statut, solde et niveau', () => {
    const etat = etatDeLaCarte(
      {
        carte: { numero: 'BSC0123456789ABCDEF', statut: 'blocked', debutLe: new Date('2027-01-15T09:00:00Z'), tauxMinimumBp: 400 },
        disponibleCents: 800,
        detteCents: 0,
        achats: [],
      },
      REGLE_ANCIENNETE,
      MAINTENANT
    )
    expect(etat.numero).toBe('BSC0123456789ABCDEF')
    expect(etat.active).toBe(false)
    expect(etat.soldeCents).toBe(800)
    expect(etat.niveau.tauxBp).toBe(400)
    expect(etat.niveau.tauxMinimumApplique).toBe(true)
  })

  it('solde affiché négatif tant qu’une dette court', () => {
    const etat = etatDeLaCarte(
      {
        carte: { numero: 'BSC0123456789ABCDEF', statut: 'active', debutLe: new Date('2027-01-15T09:00:00Z'), tauxMinimumBp: null },
        disponibleCents: 0,
        detteCents: 150,
        achats: [],
      },
      REGLE_ANCIENNETE,
      MAINTENANT
    )
    expect(etat.soldeCents).toBe(-150)
    expect(etat.detteCents).toBe(150)
  })

  it('ancienne ligne sans colonne de dette : dette à 0', async () => {
    const { client } = fauxClient({
      loyalty_cards: { data: LIGNE_CARTE },
      loyalty_customers: { data: { loyalty_balance_cents: 500, loyalty_debt_cents: null } },
      loyalty_purchases: { data: [] },
    })
    expect((await chargerCarte(client, 'cust-1', MAINTENANT))?.detteCents).toBe(0)
  })

  it('carteDuClient : lit puis calcule avec la règle donnée', async () => {
    const { client } = fauxClient({
      loyalty_cards: { data: LIGNE_CARTE },
      loyalty_customers: { data: { loyalty_balance_cents: 0 } },
      loyalty_purchases: { data: [{ eligible_cents: 35000, refunded_cents: 0, purchased_at: '2027-06-01T10:00:00Z' }] },
    })
    const etat = await carteDuClient(client, 'cust-1', MAINTENANT, REGLE_PALIERS)
    expect(etat?.niveau.niveau.id).toBe('argent')
    expect(await carteDuClient(fauxClient({}).client, 'cust-1', MAINTENANT, REGLE_PALIERS)).toBeNull()
  })
})
