import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const etat = vi.hoisted(() => ({ ouverte: true }))
vi.mock('./ouverture', () => ({
  get CAGNOTTE_OUVERTE() {
    return etat.ouverte
  },
}))
const fiche = vi.hoisted(() => vi.fn())
vi.mock('./carte', () => ({ chargerFiche: fiche }))
import { crediterAchat, ErreurCagnotte, moteurActif, utiliserBon } from './moteur'

const rpc = vi.fn()
const client = { rpc } as unknown as SupabaseClient
const achat = { customerId: 'c', orderRef: '1', canal: 'online' as const, baseCents: 5000, le: new Date('2027-03-01T10:00:00Z') }

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({
    data: { idempotent_skip: false, earned_cents: 200, welcome_bonus_unlocked_cents: 0, referee_bonus_cents: 0, commission_cents: 0, referrer_id: null, balance_cents: 200 },
    error: null,
  })
  fiche.mockReset().mockResolvedValue({ active: true, tauxMinimumBp: 0, soldeCents: 0, detteCents: 0, achats: [{ le: new Date('2027-02-01T10:00:00Z'), montantCents: 30000 }] })
})
afterEach(() => {
  etat.ouverte = true
  vi.unstubAllEnvs()
})

describe('moteurActif', () => {
  it('seulement ouverte ET en production', () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    expect(moteurActif()).toBe(true)
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(moteurActif()).toBe(false)
    vi.stubEnv('VERCEL_ENV', 'production')
    etat.ouverte = false
    expect(moteurActif()).toBe(false)
  })
})

describe('crediterAchat', () => {
  it('taux du niveau, montants de la règle du 22/12, codes nettoyés', async () => {
    await crediterAchat(client, { ...achat, codeParrain: ' bs-abcde ', codesRemise: [' noel10 ', ''] })
    expect(rpc).toHaveBeenCalledWith('fidelite_crediter_achat', expect.objectContaining({
      p_rate_bp: 400, p_eligible_cents: 5000, p_referred_by_code_used: 'BS-ABCDE', p_discount_codes: ['NOEL10'],
      p_welcome_cents: 300, p_referral_bonus_cents: 500, p_referral_min_cents: 6000, p_commission_bp: 500,
    }))
  })

  it('sans fiche ou fiche bloquée : aucun appel', async () => {
    fiche.mockResolvedValue(null)
    expect(await crediterAchat(client, achat)).toEqual({ credite: false, raison: 'sans_carte' })
    fiche.mockResolvedValue({ active: false, achats: [] })
    expect(await crediterAchat(client, achat)).toEqual({ credite: false, raison: 'carte_bloquee' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('une erreur de base remonte, avec un code quand le client est anonymisé', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    await expect(utiliserBon(client, { customerId: 'c', orderRef: '1', cents: 500, canal: 'online' })).rejects.toThrow('boom')
    rpc.mockResolvedValue({ data: null, error: { message: 'customer_anonymized: c' } })
    await expect(crediterAchat(client, achat)).rejects.toMatchObject({ code: 'client_anonymise' } satisfies Partial<ErreurCagnotte>)
  })
})
