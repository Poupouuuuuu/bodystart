import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  anonymiserInactifs,
  creerCarte,
  crediterAchat,
  ErreurCagnotte,
  expirerCagnottes,
  montantUtilisableMax,
  moteurActif,
  retourAchat,
  retourCumule,
  utiliserCagnotte,
} from './moteur'
import { REGLE_ANCIENNETE } from './regles'

type Resultat = { data?: unknown; error?: { message: string } | null }

/** Faux client : lectures par table (chargerCarte) et réponses rpc par fonction. */
function fauxClient(parTable: Record<string, Resultat>, parRpc: Record<string, Resultat> = {}) {
  const rpc = vi.fn(async (fonction: string, _args: Record<string, unknown>) => {
    const r = parRpc[fonction] ?? {}
    return { data: r.data ?? null, error: r.error ?? null }
  })
  const from = vi.fn((table: string) => {
    const r = parTable[table] ?? {}
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const q: any = {}
    for (const m of ['select', 'eq', 'gte', 'lte', 'maybeSingle', 'returns']) q[m] = vi.fn(() => q)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    q.then = (res: any, rej: any) => Promise.resolve({ data: r.data ?? null, error: r.error ?? null }).then(res, rej)
    return q
  })
  return { client: { from, rpc } as unknown as SupabaseClient, rpc }
}

const CARTE = { card_number: 'BSC0123456789ABCDEF', status: 'active', started_at: '2027-01-15T09:00:00Z', min_rate_bp: null }
const FICHE = { loyalty_balance_cents: 0, loyalty_debt_cents: 0 }

describe('montantUtilisableMax', () => {
  it('solde dans la limite de 50 % du ticket', () => {
    expect(montantUtilisableMax(1500, 4000)).toBe(1500)
    expect(montantUtilisableMax(5000, 4000)).toBe(2000)
    expect(montantUtilisableMax(5000, 4001)).toBe(2000)
  })

  it('rien sous 1 €, rien avec un code en %', () => {
    expect(montantUtilisableMax(99, 4000)).toBe(0)
    expect(montantUtilisableMax(5000, 150)).toBe(0)
    expect(montantUtilisableMax(100, 200)).toBe(100)
    expect(montantUtilisableMax(5000, 4000, { codePourcentage: true })).toBe(0)
    expect(montantUtilisableMax(Number.NaN, 4000)).toBe(0)
  })
})

describe('crediterAchat', () => {
  const entree = { customerId: 'c1', orderRef: 'gid://shopify/Order/1', canal: 'online' as const, baseCents: 10000, le: new Date('2028-02-01T12:00:00+01:00') }

  it('taux calculé sur les achats d’avant, puis appel SQL', async () => {
    const { client, rpc } = fauxClient(
      {
        loyalty_cards: { data: CARTE },
        loyalty_customers: { data: FICHE },
        loyalty_purchases: { data: [{ eligible_cents: 25000, refunded_cents: 0, purchased_at: '2027-06-01T10:00:00Z' }] },
      },
      {
        fidelite_crediter_achat: {
          data: {
            idempotent_skip: false,
            earned_cents: 400,
            expires_at: '2028-12-31T23:00:00+00:00',
            is_first_purchase: false,
            welcome_bonus_unlocked_cents: 0,
            referral_bonus_cents: 500,
            referee_bonus_cents: 0,
            referee_had_bs_discount: true,
            referrer_id: 'p1',
            balance_cents: 900,
            debt_cents: 0,
          },
        },
      }
    )
    const r = await crediterAchat(
      client,
      { ...entree, codeParrain: '  bs-abcde ', codesRemise: [' bs-abcde', 'NOEL10', '', null, 'BS-ABCDE'] },
      REGLE_ANCIENNETE
    )
    expect(r).toEqual({
      credite: true,
      tauxBp: 400,
      gainCents: 400,
      finDeValidite: '2028-12-31T23:00:00+00:00',
      premierAchat: false,
      bonusDebloqueCents: 0,
      parrainageFilleulCents: 0,
      parrainageParrainCents: 500,
      remiseBsEue: true,
      parrainId: 'p1',
      soldeCents: 900,
      detteCents: 0,
    })
    expect(rpc).toHaveBeenCalledWith('fidelite_crediter_achat', {
      p_customer_id: 'c1',
      p_order_ref: 'gid://shopify/Order/1',
      p_channel: 'online',
      p_eligible_cents: 10000,
      p_rate_bp: 400,
      p_purchased_at: '2028-02-01T11:00:00.000Z',
      p_referred_by_code_used: 'BS-ABCDE',
      p_staff_user_id: null,
      p_referral_bonus_cents: 500,
      p_discount_codes: ['BS-ABCDE', 'NOEL10'],
    })
  })

  it('sans carte ou carte bloquée : rien n’est crédité, pas d’appel SQL', async () => {
    const sans = fauxClient({ loyalty_customers: { data: FICHE }, loyalty_purchases: { data: [] } })
    expect(await crediterAchat(sans.client, entree, REGLE_ANCIENNETE)).toEqual({ credite: false, raison: 'sans_carte', tauxBp: null })
    const bloquee = fauxClient({ loyalty_cards: { data: { ...CARTE, status: 'blocked' } }, loyalty_customers: { data: FICHE }, loyalty_purchases: { data: [] } })
    expect(await crediterAchat(bloquee.client, entree, REGLE_ANCIENNETE)).toEqual({ credite: false, raison: 'carte_bloquee', tauxBp: null })
    expect(sans.rpc).not.toHaveBeenCalled()
    expect(bloquee.rpc).not.toHaveBeenCalled()
  })

  it('commande déjà traitée : signalée, pas recréditée', async () => {
    const { client } = fauxClient(
      { loyalty_cards: { data: CARTE }, loyalty_customers: { data: FICHE }, loyalty_purchases: { data: [] } },
      { fidelite_crediter_achat: { data: { idempotent_skip: true } } }
    )
    expect(await crediterAchat(client, entree, REGLE_ANCIENNETE)).toEqual({ credite: false, raison: 'deja_traite', tauxBp: 300 })
  })
})

describe('utiliserCagnotte', () => {
  const entree = { customerId: 'c1', orderRef: 'caisse-1', montantCents: 500, canal: 'in_store' as const, ticketCents: 2000 }

  it('transmet minimum et plafond du 31/10', async () => {
    const { client, rpc } = fauxClient({}, { fidelite_utiliser: { data: { idempotent_skip: false, balance_cents: 199 } } })
    expect(await utiliserCagnotte(client, entree)).toEqual({ dejaTraite: false, soldeCents: 199 })
    expect(rpc).toHaveBeenCalledWith('fidelite_utiliser', {
      p_customer_id: 'c1',
      p_order_ref: 'caisse-1',
      p_amount_cents: 500,
      p_channel: 'in_store',
      p_ticket_cents: 2000,
      p_staff_user_id: null,
      p_min_cents: 100,
      p_cap_ratio: 0.5,
    })
  })

  it('refus SQL traduits en codes stables', async () => {
    for (const [message, code] of [
      ['insufficient_balance: balance=0 requested=500', 'solde_insuffisant'],
      ['below_minimum: amount=50 minimum=100', 'sous_le_minimum'],
      ['above_cap: amount=600 ticket=1000', 'au_dessus_du_plafond'],
      ['customer_anonymized: c1', 'client_anonymise'],
      ['connection reset', 'base'],
    ] as const) {
      const { client } = fauxClient({}, { fidelite_utiliser: { error: { message } } })
      const erreur = await utiliserCagnotte(client, entree).catch((e: unknown) => e)
      expect(erreur).toBeInstanceOf(ErreurCagnotte)
      expect((erreur as ErreurCagnotte).code).toBe(code)
    }
  })

  it('non cumulable avec un code en % : refusé sans appel', async () => {
    const { client, rpc } = fauxClient({})
    await expect(utiliserCagnotte(client, { ...entree, codePourcentage: true })).rejects.toMatchObject({ code: 'non_cumulable' })
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('retourAchat', () => {
  it('traité, déjà traité, commande inconnue', async () => {
    const ok = fauxClient({}, {
      fidelite_retour: {
        data: { idempotent_skip: false, earn_reversed_cents: 250, debt_added_cents: 150, spend_recredited_cents: 0, balance_cents: 0, debt_cents: 150 },
      },
    })
    expect(await retourAchat(ok.client, { refundRef: 'r1', orderRef: 'o1', baseRembourseeCents: 5000 })).toEqual({
      traite: true,
      gainRetireCents: 250,
      detteAjouteeCents: 150,
      cagnotteRecrediteeCents: 0,
      soldeCents: 0,
      detteCents: 150,
    })
    expect(ok.rpc).toHaveBeenCalledWith('fidelite_retour', { p_refund_ref: 'r1', p_order_ref: 'o1', p_refunded_eligible_cents: 5000, p_spend_recredit_cents: null })

    const deja = fauxClient({}, { fidelite_retour: { data: { idempotent_skip: true } } })
    expect(await retourAchat(deja.client, { refundRef: 'r1', orderRef: 'o1', baseRembourseeCents: 5000 })).toEqual({ traite: false, raison: 'deja_traite' })

    const inconnue = fauxClient({}, { fidelite_retour: { data: { idempotent_skip: false, reason: 'unknown_order' } } })
    expect(await retourAchat(inconnue.client, { refundRef: 'r2', orderRef: 'o9', baseRembourseeCents: 100, cagnotteARecrediterCents: 400 })).toEqual({
      traite: false,
      raison: 'commande_inconnue',
    })
    expect(inconnue.rpc).toHaveBeenCalledWith('fidelite_retour', { p_refund_ref: 'r2', p_order_ref: 'o9', p_refunded_eligible_cents: 100, p_spend_recredit_cents: 400 })
  })
})

describe('retourCumule', () => {
  it('passe la part cumulée à fidelite_retour_cumul (centimes entiers, jamais négatifs)', async () => {
    const ok = fauxClient({}, {
      fidelite_retour_cumul: {
        data: { idempotent_skip: false, earn_reversed_cents: 75, debt_added_cents: 0, spend_recredited_cents: 20, balance_cents: 300, debt_cents: 0 },
      },
    })
    expect(
      await retourCumule(ok.client, { refundRef: '9001', orderRef: '6123', produitsRembourseCumulCents: 2500.4, produitsCommandeCents: 10000 })
    ).toEqual({ traite: true, gainRetireCents: 75, detteAjouteeCents: 0, cagnotteRecrediteeCents: 20, soldeCents: 300, detteCents: 0 })
    expect(ok.rpc).toHaveBeenCalledWith('fidelite_retour_cumul', {
      p_refund_ref: '9001',
      p_order_ref: '6123',
      p_refunded_products_cents: 2500,
      p_order_products_cents: 10000,
    })

    const neg = fauxClient({}, { fidelite_retour_cumul: { data: { idempotent_skip: true } } })
    expect(
      await retourCumule(neg.client, { refundRef: '9002', orderRef: '6123', produitsRembourseCumulCents: -5, produitsCommandeCents: -1 })
    ).toEqual({ traite: false, raison: 'deja_traite' })
    expect(neg.rpc).toHaveBeenCalledWith('fidelite_retour_cumul', {
      p_refund_ref: '9002',
      p_order_ref: '6123',
      p_refunded_products_cents: 0,
      p_order_products_cents: 0,
    })
  })
})

describe('carte, expiration, anonymisation', () => {
  it('creerCarte : bonus de 3 € par défaut, début d’ancienneté au choix', async () => {
    const { client, rpc } = fauxClient({}, { fidelite_creer_carte: { data: { created: true, card_id: 'k1', card_number: 'BSC0000000000000001' } } })
    expect(await creerCarte(client, { customerId: 'c1' })).toEqual({ creee: true, numero: 'BSC0000000000000001' })
    expect(rpc).toHaveBeenLastCalledWith('fidelite_creer_carte', { p_customer_id: 'c1', p_bonus_cents: 300, p_started_at: null })
    await creerCarte(client, { customerId: 'c1', bonusCents: 0, debutLe: new Date('2026-05-01T00:00:00+02:00') })
    expect(rpc).toHaveBeenLastCalledWith('fidelite_creer_carte', { p_customer_id: 'c1', p_bonus_cents: 0, p_started_at: '2026-04-30T22:00:00.000Z' })
  })

  it('expirerCagnottes et anonymiserInactifs (3 ans)', async () => {
    const { client, rpc } = fauxClient({}, {
      fidelite_expirer: { data: { customers: 2, expired_cents: 750 } },
      fidelite_anonymiser: { data: { customers: 1 } },
    })
    expect(await expirerCagnottes(client)).toEqual({ clients: 2, expireCents: 750 })
    expect(await anonymiserInactifs(client)).toEqual({ clients: 1 })
    expect(rpc).toHaveBeenLastCalledWith('fidelite_anonymiser', { p_years: 3, p_limit: 500 })
  })

  it('erreur de base : ErreurCagnotte « base »', async () => {
    const { client } = fauxClient({}, { fidelite_expirer: { error: { message: 'permission denied' } } })
    await expect(expirerCagnottes(client)).rejects.toMatchObject({ code: 'base', message: '[fidelite_expirer] permission denied' })
  })
})

describe('moteurActif', () => {
  it('production et FIDELITE_MOTEUR=actif seulement', () => {
    expect(moteurActif({ VERCEL_ENV: 'production', FIDELITE_MOTEUR: 'actif' })).toBe(true)
    expect(moteurActif({ VERCEL_ENV: 'preview', FIDELITE_MOTEUR: 'actif' })).toBe(false)
    expect(moteurActif({ VERCEL_ENV: 'production' })).toBe(false)
    expect(moteurActif({})).toBe(false)
  })
})
