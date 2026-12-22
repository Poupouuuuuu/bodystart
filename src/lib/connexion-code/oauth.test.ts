import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./config', () => ({ CLIENT_CONNEXION: 'client-test', CONNEXION_PAR_CODE: true, COOKIE_CONNECTE: 'bs-connecte' }))
import { cheminSur, echangerCode, identiteValable, memeOrigine, origineDe, preparerDepart, RefusShopify, renouveler } from './oauth'

const SITE = 'https://bodystart-nutrition.fr'
const entetes = (h: Record<string, string>) => new Headers(h)
const jwt = (c: object) => `x.${Buffer.from(JSON.stringify(c)).toString('base64url')}.y`
const identite = (nonce: string, o: object = {}) =>
  jwt({ iss: 'https://shopify.com/authentication/103076790614', aud: 'client-test', nonce, exp: Date.now() / 1000 + 600, ...o })
const appel = vi.fn()

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', SITE)
  appel.mockReset()
  vi.stubGlobal('fetch', appel)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('retour après connexion', () => {
  it('garde un chemin du site, refuse tout le reste', () => {
    expect(cheminSur('/account?tab=orders')).toBe('/account?tab=orders')
    for (const c of ['https://pirate.fr', '//pirate.fr', '/\\pirate.fr', '/a\nb', 'compte', '', null, `/${'a'.repeat(600)}`]) expect(cheminSur(c)).toBe('/account')
  })
})

describe('origines', () => {
  it('le site, et l’aperçu de la branche seulement en preview', () => {
    expect(origineDe(entetes({ host: 'bodystart-nutrition.fr' }))).toBe(SITE)
    expect(origineDe(entetes({ host: 'pirate.fr' }))).toBeNull()
    vi.stubEnv('VERCEL_BRANCH_URL', 'apercu.vercel.app')
    expect(origineDe(entetes({ host: 'apercu.vercel.app' }))).toBeNull()
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(origineDe(entetes({ 'x-forwarded-host': 'apercu.vercel.app' }))).toBe('https://apercu.vercel.app')
  })

  it('une écriture ne vient que de la même adresse', () => {
    expect(memeOrigine(entetes({ host: 'bodystart-nutrition.fr', origin: SITE }))).toBe(true)
    expect(memeOrigine(entetes({ host: 'bodystart-nutrition.fr', origin: 'https://pirate.fr' }))).toBe(false)
    expect(memeOrigine(entetes({ host: 'bodystart-nutrition.fr', origin: 'null' }))).toBe(false)
    expect(memeOrigine(entetes({ host: 'bodystart-nutrition.fr' }))).toBe(false)
  })
})

describe('départ', () => {
  it('le secret reste chez nous, Shopify n’en reçoit que l’empreinte', () => {
    const { url, depart } = preparerDepart(SITE, { retour: '/products', email: 'a@exemple.fr', offres: true })
    const p = new URL(url).searchParams
    expect(p.get('redirect_uri')).toBe(`${SITE}/account/authorize`)
    expect(p.get('code_challenge')).toBe(createHash('sha256').update(depart.verificateur).digest('base64url'))
    expect(url).not.toContain(depart.verificateur)
    expect([p.get('state'), p.get('nonce'), p.get('login_hint'), p.get('login_hint_mode'), p.get('marketing_consent')]).toEqual([depart.etat, depart.nonce, 'a@exemple.fr', 'submit', 'true'])
    expect(depart.retour).toBe('/products')
  })

  it('sans accord coché, aucune inscription aux e-mails', () => {
    expect(new URL(preparerDepart(SITE, { email: 'a@exemple.fr' }).url).searchParams.has('marketing_consent')).toBe(false)
  })
})

describe('jetons', () => {
  const depart = { etat: 'e', nonce: 'n', verificateur: 'v', retour: '/account' }
  const reponse = (o: object, status = 200) => new Response(JSON.stringify(o), { status })

  it('échange le code avec le secret et vérifie l’identité', async () => {
    appel.mockResolvedValue(reponse({ access_token: 'a', refresh_token: 'r', id_token: identite('n'), expires_in: 7200 }))
    expect(await echangerCode('code', depart, SITE)).toMatchObject({ acces: 'a', renouvellement: 'r', duree: 7200 })
    const corps = new URLSearchParams(appel.mock.calls[0][1].body)
    expect([corps.get('code_verifier'), corps.get('grant_type'), corps.get('client_id')]).toEqual(['v', 'authorization_code', 'client-test'])
  })

  it('refuse une identité prévue pour une autre demande, un autre site ou expirée', async () => {
    expect(identiteValable(identite('n'), 'n')).toBe(true)
    for (const [j, n] of [[identite('n'), 'autre'], [identite('n', { aud: 'autre' }), 'n'], [identite('n', { exp: 1 }), 'n'], [identite('n', { iss: 'https://pirate.fr' }), 'n'], ['abc', 'n'], [null, 'n']] as const)
      expect(identiteValable(j, n)).toBe(false)
    appel.mockResolvedValue(reponse({ access_token: 'a', id_token: identite('autre') }))
    await expect(echangerCode('code', depart, SITE)).rejects.toBeInstanceOf(RefusShopify)
  })

  it('distingue un refus (déconnecter) d’une panne (garder la session)', async () => {
    appel.mockResolvedValue(reponse({ error: 'invalid_grant' }, 400))
    await expect(renouveler('r1', SITE)).rejects.toBeInstanceOf(RefusShopify)
    for (const status of [403, 429, 503]) {
      appel.mockResolvedValue(reponse({}, status))
      await expect(renouveler(`r${status}`, SITE)).rejects.not.toBeInstanceOf(RefusShopify)
    }
  })

  it('un renouvellement demandé trois fois en même temps ne part qu’une fois', async () => {
    appel.mockImplementation(async () => reponse({ access_token: 'neuf', refresh_token: 'r-neuf' }))
    const r = await Promise.all([renouveler('r-unique', SITE), renouveler('r-unique', SITE), renouveler('r-unique', SITE)])
    expect(r.map((j) => j.acces)).toEqual(['neuf', 'neuf', 'neuf'])
    expect(appel).toHaveBeenCalledTimes(1)
  })
})
