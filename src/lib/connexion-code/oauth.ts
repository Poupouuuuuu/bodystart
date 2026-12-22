// Protocole de connexion Shopify (OAuth 2.0 + PKCE, client public), côté
// serveur. Documentation : shopify.dev/docs/api/customer. Testé dans
// oauth.test.ts.
import { createHash, randomBytes } from 'node:crypto'
import { CLIENT_CONNEXION } from './config'

/** Numéro de la boutique, tel que Shopify l'écrit dans ses adresses. */
const BOUTIQUE = '103076790614'
const SERVICE = `https://shopify.com/authentication/${BOUTIQUE}`
export const RETOUR_CONNEXION = '/account/authorize'
export const AGENT = 'BodyStart/1.0'

export interface Jetons {
  acces: string
  renouvellement: string | null
  identite: string | null
  /** Durée de vie du jeton d'accès, en secondes. */
  duree: number
}

/** Ce que le navigateur garde entre le départ vers Shopify et le retour. */
export interface Depart {
  etat: string
  nonce: string
  verificateur: string
  retour: string
}

const alea = () => randomBytes(32).toString('base64url')

/** Chemin du site seulement : jamais une autre adresse. */
export function cheminSur(chemin: string | null | undefined): string {
  return chemin && chemin.length <= 500 && /^\/(?![/\\])[^\s\\]*$/.test(chemin) ? chemin : '/account'
}

/** Origines déclarées chez Shopify : le site et l'aperçu de la branche. */
export function originesPermises(): string[] {
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/$/, '')
  const branche = process.env.VERCEL_ENV === 'preview' ? process.env.VERCEL_BRANCH_URL : null
  return [...(site ? [site] : []), ...(branche ? [`https://${branche}`] : [])]
}

/** L'origine de la requête si elle est déclarée, sinon null. */
export function origineDe(headers: Headers): string | null {
  const hote = headers.get('x-forwarded-host') ?? headers.get('host')
  return originesPermises().find((o) => new URL(o).host === hote) ?? null
}

/** Une écriture ne vient que de nos pages (protection contre un formulaire posé ailleurs). */
export function memeOrigine(headers: Headers): boolean {
  const origine = headers.get('origin')
  const hote = headers.get('x-forwarded-host') ?? headers.get('host')
  try {
    return !!origine && !!hote && new URL(origine).host === hote
  } catch {
    return false
  }
}

export function preparerDepart(origine: string, options: { retour?: string | null; email?: string | null; offres?: boolean } = {}): { url: string; depart: Depart } {
  const depart: Depart = { etat: alea(), nonce: alea(), verificateur: alea(), retour: cheminSur(options.retour) }
  const url = new URL(`${SERVICE}/oauth/authorize`)
  const p = url.searchParams
  p.set('scope', 'openid email customer-account-api:full')
  p.set('client_id', CLIENT_CONNEXION)
  p.set('response_type', 'code')
  p.set('redirect_uri', `${origine}${RETOUR_CONNEXION}`)
  p.set('state', depart.etat)
  p.set('nonce', depart.nonce)
  p.set('code_challenge', createHash('sha256').update(depart.verificateur).digest('base64url'))
  p.set('code_challenge_method', 'S256')
  p.set('locale', 'fr')
  p.set('region_country', 'FR')
  if (options.email) {
    // L'e-mail saisi chez nous part tout de suite : Shopify envoie le code.
    p.set('login_hint', options.email)
    p.set('login_hint_mode', 'submit')
  }
  if (options.offres) p.set('marketing_consent', 'true')
  return { url: url.toString(), depart }
}

export class RefusShopify extends Error {}

async function demanderJetons(corps: Record<string, string>, origine: string): Promise<Jetons> {
  const res = await fetch(`${SERVICE}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', Origin: origine, 'User-Agent': AGENT },
    body: new URLSearchParams({ client_id: CLIENT_CONNEXION, ...corps }).toString(),
    cache: 'no-store',
  })
  // 400 ou 401 : le code ou le jeton ne vaut plus rien. Autre (403, 429, 5xx) :
  // panne ou blocage passager, on ne déconnecte personne.
  if (res.status === 400 || res.status === 401) throw new RefusShopify(`jetons refusés (${res.status})`)
  if (!res.ok) throw new Error(`jetons indisponibles (${res.status})`)
  const j = (await res.json()) as { access_token?: string; refresh_token?: string; id_token?: string; expires_in?: number }
  if (!j.access_token) throw new Error('réponse sans jeton')
  return { acces: j.access_token, renouvellement: j.refresh_token ?? null, identite: j.id_token ?? null, duree: j.expires_in ?? 3600 }
}

/** Le jeton d'identité vient directement de Shopify : on vérifie à qui et à quelle demande il répond. */
export function identiteValable(jwt: string | null, nonce: string, maintenant = Date.now()): boolean {
  try {
    const c = JSON.parse(Buffer.from(jwt!.split('.')[1], 'base64url').toString('utf8')) as Record<string, unknown>
    const pour = Array.isArray(c.aud) ? c.aud : [c.aud]
    return c.iss === SERVICE && pour.includes(CLIENT_CONNEXION) && c.nonce === nonce && typeof c.exp === 'number' && c.exp * 1000 > maintenant
  } catch {
    return false
  }
}

export async function echangerCode(code: string, depart: Depart, origine: string): Promise<Jetons> {
  const jetons = await demanderJetons(
    { grant_type: 'authorization_code', code, redirect_uri: `${origine}${RETOUR_CONNEXION}`, code_verifier: depart.verificateur },
    origine
  )
  if (!identiteValable(jetons.identite, depart.nonce)) throw new RefusShopify("jeton d'identité refusé")
  return jetons
}

// Un jeton de renouvellement ne sert qu'une fois. Plusieurs appels partent en
// même temps au chargement d'une page : ils partagent la même réponse.
const enCours = new Map<string, Promise<Jetons>>()
export function renouveler(jeton: string, origine: string): Promise<Jetons> {
  const deja = enCours.get(jeton)
  if (deja) return deja
  const demande = demanderJetons({ grant_type: 'refresh_token', refresh_token: jeton }, origine)
  enCours.set(jeton, demande)
  const oublier = () => enCours.delete(jeton)
  demande.then(() => setTimeout(oublier, 30_000).unref?.(), oublier)
  return demande
}

/** Déconnexion chez Shopify aussi : sinon le compte se rouvrirait sans code. */
export function adresseDeconnexion(identite: string, origine: string): string {
  const url = new URL(`${SERVICE}/logout`)
  url.searchParams.set('id_token_hint', identite)
  url.searchParams.set('post_logout_redirect_uri', origine)
  return url.toString()
}
