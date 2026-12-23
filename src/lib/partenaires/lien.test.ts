// @vitest-environment jsdom
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ ouvert: true, lire: vi.fn() }))
vi.mock('./ouverture', () => ({ get PARTENAIRES_OUVERTS() { return m.ouvert } }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({
  getLoyaltyAdminClient: () => ({ from: () => ({ select: () => ({ eq: (_: string, code: string) => ({ eq: (__: string, statut: string) => ({ maybeSingle: () => m.lire(code, statut) }) }) }) }) }),
}))
import { GET as verifier } from '@/app/api/partenaires/code/route'
import { GET as ouvrir } from '@/app/avec/[code]/route'
import { avecBon, codeLienPose, garderCodeLien, lireCodeLien, oublierCodeLien } from './lien'

beforeEach(() => {
  m.ouvert = true
  m.lire.mockReset().mockResolvedValue({ data: null, error: null })
  window.localStorage.clear()
  oublierCodeLien()
  vi.useRealTimers()
})

describe('/avec/CODE', () => {
  const aller = async (code: string) => ouvrir(new NextRequest(`https://bodystart-nutrition.fr/avec/${code}`), { params: Promise.resolve({ code }) })
  it('ouvre l’accueil avec le code et l’origine, hors de Google', async () => {
    const r = await aller('martin')
    expect(r.status).toBe(307)
    expect(r.headers.get('location')).toBe('https://bodystart-nutrition.fr/?avec=MARTIN&utm_source=partenaire&utm_medium=lien&utm_campaign=MARTIN')
    expect(r.headers.get('x-robots-tag')).toBe('noindex, nofollow')
  })
  it('code mal écrit, code de la boutique ou programme fermé : l’accueil seul', async () => {
    for (const c of ['a', 'BON5', 'MARTIN10', '%2F%2Fpirate.example', '\\pirate']) expect((await aller(c)).headers.get('location')).toMatch(/^https:\/\/bodystart-nutrition\.fr\/(\?avec=[A-Z0-9]+&utm_.*)?$/)
    expect((await aller('BON5')).headers.get('location')).toBe('https://bodystart-nutrition.fr/')
    m.ouvert = false
    expect((await aller('MARTIN')).headers.get('location')).toBe('https://bodystart-nutrition.fr/')
  })
})

describe('le code marche-t-il ?', () => {
  const demander = async (code: string) => {
    const r = await verifier(new NextRequest(`https://x/api/partenaires/code?code=${code}`))
    return [r.status, (await r.json()).actif, r.headers.get('cache-control')]
  }
  it('oui seulement pour un partenaire actif, et rien d’autre n’est dit', async () => {
    m.lire.mockResolvedValue({ data: { id: 'p1' }, error: null })
    expect(await demander('martin')).toEqual([200, true, 'public, max-age=0, s-maxage=300'])
    expect(m.lire).toHaveBeenCalledWith('MARTIN', 'actif')
  })
  it('inconnu, base en panne, fermé : non, jamais gardé', async () => {
    expect(await demander('MARTIN')).toEqual([200, false, 'no-store'])
    vi.spyOn(console, 'error').mockImplementation(() => {})
    m.lire.mockResolvedValue({ data: null, error: { message: 'panne' } })
    expect(await demander('MARTIN')).toEqual([500, false, 'no-store'])
    m.lire.mockClear()
    m.ouvert = false
    expect(await demander('MARTIN')).toEqual([404, false, 'no-store'])
    expect(m.lire).not.toHaveBeenCalled()
  })
})

describe('code gardé sur l’appareil', () => {
  it('le mot du code et sa fin, 30 jours, rien d’autre', () => {
    vi.useFakeTimers({ now: new Date('2027-01-10T12:00:00Z') })
    garderCodeLien('MARTIN')
    expect(JSON.parse(window.localStorage.getItem('bs-code-lien')!)).toEqual({ code: 'MARTIN', fin: Date.parse('2027-02-09T12:00:00Z') })
    expect(lireCodeLien()).toBe('MARTIN')
    oublierCodeLien()
    expect([lireCodeLien(), window.localStorage.length]).toEqual([null, 0])
  })
  it('périmé, ou écrit autrement : ignoré', () => {
    window.localStorage.setItem('bs-code-lien', JSON.stringify({ code: 'MARTIN', fin: Date.now() - 1 }))
    expect(lireCodeLien()).toBeNull()
    window.localStorage.setItem('bs-code-lien', '{')
    expect(lireCodeLien()).toBeNull()
  })
})

describe('code du lien et bon de cagnotte', () => {
  it('le bon prend la place du code du lien et d’un autre bon, pas celle d’un autre code', () => {
    expect(avecBon(['martin', 'BON5', 'ROUE12'], 'BON10', 'MARTIN')).toEqual(['ROUE12', 'BON10'])
    expect(avecBon(['MARTIN'], 'BON5', null)).toEqual(['MARTIN', 'BON5'])
  })
  it('posé seulement s’il est accepté par Shopify', () => {
    expect(codeLienPose([{ code: 'martin', applicable: true }], 'MARTIN')).toBe(true)
    expect(codeLienPose([{ code: 'MARTIN', applicable: false }], 'MARTIN')).toBe(false)
    expect([codeLienPose([], 'MARTIN'), codeLienPose(null, null)]).toEqual([false, false])
  })
})
