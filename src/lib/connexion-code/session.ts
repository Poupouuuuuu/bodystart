// Session du client connecté par code : trois cookies que les scripts de la
// page ne lisent pas. À appeler depuis une route (écrit des cookies).
import { cookies, headers } from 'next/headers'
import { COOKIE_CONNECTE } from './config'
import { lireIdentite, SessionExpiree } from './compte-shopify'
import { origineDe, RefusShopify, renouveler, type Depart, type Jetons } from './oauth'

const ACCES = 'bs-compte-a'
const RENOUVELLEMENT = 'bs-compte-r'
const IDENTITE = 'bs-compte-i'
const DEPART = 'bs-compte-d'
const TRENTE_JOURS = 30 * 24 * 3600

const base = { path: '/', sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' }
const secret = { ...base, httpOnly: true }

type Magasin = Awaited<ReturnType<typeof cookies>>

export function poserSession(c: Magasin, j: Jetons): void {
  // Une minute de marge : le jeton n'expire jamais en cours de requête.
  c.set(ACCES, j.acces, { ...secret, maxAge: Math.max(60, j.duree - 60) })
  if (j.renouvellement) c.set(RENOUVELLEMENT, j.renouvellement, { ...secret, maxAge: TRENTE_JOURS })
  // Shopify ne le redonne pas au renouvellement : on prolonge celui de la connexion, la déconnexion en a besoin.
  const identite = j.identite ?? c.get(IDENTITE)?.value
  if (identite) c.set(IDENTITE, identite, { ...secret, maxAge: TRENTE_JOURS })
  c.set(COOKIE_CONNECTE, '1', { ...base, maxAge: j.renouvellement || c.get(RENOUVELLEMENT) ? TRENTE_JOURS : j.duree })
}

export function effacerSession(c: Magasin): void {
  for (const nom of [ACCES, RENOUVELLEMENT, IDENTITE, COOKIE_CONNECTE]) c.set(nom, '', { ...base, maxAge: 0 })
}

export const jetonIdentite = (c: Magasin) => c.get(IDENTITE)?.value ?? null

/** Le temps de lire l'e-mail et de taper le code. */
export function garderDepart(c: Magasin, d: Depart): void {
  c.set(DEPART, JSON.stringify(d), { ...secret, maxAge: 30 * 60 })
}

export function reprendreDepart(c: Magasin): Depart | null {
  const brut = c.get(DEPART)?.value
  c.set(DEPART, '', { ...secret, maxAge: 0 })
  try {
    const d = JSON.parse(brut ?? '') as Depart
    return d.etat && d.nonce && d.verificateur ? d : null
  } catch {
    return null
  }
}

/**
 * Jeton d'accès du client connecté, renouvelé si besoin ; null s'il n'est pas
 * (ou plus) connecté. Panne de Shopify : erreur, la session est gardée.
 */
async function jetonAcces(neuf = false): Promise<string | null> {
  const c = await cookies()
  const acces = c.get(ACCES)?.value
  if (acces && !neuf) return acces
  const jeton = c.get(RENOUVELLEMENT)?.value
  const origine = origineDe(await headers())
  if (jeton && origine) {
    try {
      const j = await renouveler(jeton, origine)
      poserSession(c, j)
      return j.acces
    } catch (err) {
      if (!(err instanceof RefusShopify)) throw err
    }
  }
  effacerSession(c)
  return null
}

/** Exécute `lire` avec le jeton du client ; un jeton refusé est renouvelé une fois. Null : pas connecté. */
export async function avecJeton<T>(lire: (jeton: string) => Promise<T>): Promise<T | null> {
  const jeton = await jetonAcces()
  if (!jeton) return null
  try {
    return await lire(jeton)
  } catch (err) {
    if (!(err instanceof SessionExpiree)) throw err
  }
  const neuf = await jetonAcces(true)
  if (!neuf) return null
  try {
    return await lire(neuf)
  } catch (err) {
    if (!(err instanceof SessionExpiree)) throw err
    effacerSession(await cookies())
    return null
  }
}

/** Le client connecté, pour la cagnotte ; null s'il ne l'est pas ou si Shopify ne répond pas. */
export async function clientParCode() {
  try {
    return await avecJeton(lireIdentite)
  } catch (err) {
    console.warn('[compte] identité illisible :', err)
    return null
  }
}
