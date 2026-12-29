import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ ajouter: vi.fn(), ip: vi.fn(), essai: vi.fn(), permis: vi.fn(), compter: vi.fn(), noter: vi.fn(), ouvrir: vi.fn(), ouverte: true }))
vi.mock('@/lib/fidelite/ouverture', () => ({
  get CAGNOTTE_OUVERTE() {
    return m.ouverte
  },
}))
vi.mock('@/lib/fidelite/caisse', async () => ({ ajouterAchat: m.ajouter, enCents: (e: string) => Math.round(Number.parseFloat(e.replace(',', '.')) * 100) }))
vi.mock('@/lib/fidelite/caisse-limites', () => ({ ipPermise: m.ip, essaiPermis: m.essai, ajoutPermis: m.permis, compterAjout: m.compter }))
vi.mock('@/lib/fidelite/ouverture-caisse', () => ({ noterOuverture: m.ouvrir }))
vi.mock('@/lib/fidelite/journal', () => ({ noterAlerte: m.noter, texteErreur: () => 'erreur' }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({ getLoyaltyAdminClient: () => 'base' }))
import { POST } from './route'

const envoyer = async (o: object = {}) => {
  const r = await POST(new NextRequest('http://x/api/caisse', { method: 'POST', body: JSON.stringify({ prenom: ' Ana ', mobile: '06 39 98 00 01', montant: '34,90 €', ...o }) }))
  return [r.status, await r.json()]
}

beforeEach(() => {
  for (const f of [m.ajouter, m.ip, m.essai, m.permis, m.compter, m.noter, m.ouvrir]) f.mockReset()
  m.ouverte = true
  for (const f of [m.ip, m.essai, m.permis]) f.mockResolvedValue(true)
  m.compter.mockResolvedValue(undefined)
  m.ouvrir.mockResolvedValue(undefined)
  m.ajouter.mockResolvedValue({ issue: 'ajoute', commande: '1', numero: '#2434', gainCents: 104, bonusCents: 300, ventesPossibles: 1, ouverte: null })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('POST /api/caisse', () => {
  it('ajouté : le gain et le numéro de vente seulement, compté une fois', async () => {
    expect(await envoyer()).toEqual([200, { gainCents: 104, bonusCents: 300, vente: '#2434' }])
    expect(m.ajouter).toHaveBeenCalledWith('base', { prenom: 'Ana', e164: '+33639980001', cents: 3490 }, { permis: true })
    expect(m.compter).toHaveBeenCalledTimes(1)
    m.compter.mockRejectedValue(new Error('panne'))
    expect((await envoyer())[0]).toBe(200)
  })

  it('introuvable, limite atteinte : dites, rien de compté', async () => {
    for (const issue of ['introuvable', 'limite']) {
      m.ajouter.mockResolvedValue({ issue })
      expect(await envoyer()).toEqual([409, { error: issue }])
    }
    expect([m.compter.mock.calls.length, m.ouvrir.mock.calls.length]).toEqual([0, 0])
  })

  it('e-mail : gardé seulement si cet envoi ouvre la cagnotte ; la réponse ne change jamais', async () => {
    const sans = await envoyer({ email: '' })
    expect(await envoyer({ email: 'a@exemple.fr' })).toEqual(sans)
    expect(m.ouvrir).not.toHaveBeenCalled()
    m.ajouter.mockResolvedValue({ issue: 'ajoute', commande: '1', numero: '#2434', gainCents: 104, bonusCents: 300, ventesPossibles: 1, ouverte: 'c' })
    expect(await envoyer({ email: 'a@exemple.fr' })).toEqual(sans)
    expect(m.ouvrir).toHaveBeenLastCalledWith('c', { vente: '1', email: 'a@exemple.fr' })
    // Mémoire en panne : l'achat est ajouté quand même. L'e-mail ne va jamais au moteur de la caisse.
    m.ouvrir.mockRejectedValue(new Error('panne'))
    expect(await envoyer({ email: 'a@exemple.fr' })).toEqual(sans)
    expect(JSON.stringify([m.ajouter.mock.calls, m.noter.mock.calls])).not.toContain('exemple')
  })

  it('déjà ajouté, page coupée, numéro refusé', async () => {
    for (const [issue, attendu] of [['deja', [409, { error: 'deja' }]], ['coupee', [404, { error: 'fermee' }]], ['numero_refuse', [400, { error: 'mobile' }]]] as const) {
      m.ajouter.mockResolvedValue({ issue })
      expect(await envoyer()).toEqual(attendu)
    }
  })

  it('champs mal remplis : le champ à corriger, aucune recherche', async () => {
    expect(await envoyer({ prenom: 'http://x.fr' })).toEqual([400, { error: 'prenom' }])
    expect(await envoyer({ mobile: '06 12' })).toEqual([400, { error: 'mobile' }])
    expect(await envoyer({ email: 'ana@' })).toEqual([400, { error: 'email' }])
    expect(await envoyer({ montant: '-5' })).toEqual([400, { error: 'montant' }])
    expect(m.ajouter).not.toHaveBeenCalled()
  })

  it('trop d’essais, cagnotte fermée, panne, aperçu', async () => {
    m.essai.mockResolvedValue(false)
    expect(await envoyer()).toEqual([429, { error: 'trop_d_essais' }])
    m.ip.mockResolvedValue(false)
    expect((await envoyer())[0]).toBe(429)
    m.ouverte = false
    expect((await envoyer())[0]).toBe(404)
    m.ouverte = true
    for (const f of [m.ip, m.essai]) f.mockResolvedValue(true)
    m.ajouter.mockRejectedValue(new Error('x'))
    expect(await envoyer()).toEqual([500, { error: 'indisponible' }])
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect((await envoyer())[0]).toBe(503)
    vi.unstubAllEnvs()
  })

  it('journal : jamais le prénom, le mobile ni le montant', async () => {
    await envoyer()
    m.ajouter.mockResolvedValue({ issue: 'introuvable' })
    await envoyer()
    const ecrit = JSON.stringify(m.noter.mock.calls)
    expect(m.noter).toHaveBeenCalledTimes(2)
    for (const secret of ['Ana', '39980001', '3490', '34,90']) expect(ecrit).not.toContain(secret)
  })
})
