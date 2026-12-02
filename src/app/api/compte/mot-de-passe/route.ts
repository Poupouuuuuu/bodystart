import { NextRequest, NextResponse } from 'next/server'
import { shopifyFetch } from '@/lib/shopify/client'
import { CUSTOMER_ACTIVATE_BY_URL, CUSTOMER_RESET_BY_URL } from '@/lib/shopify/queries/customer'
import { COOKIE_LIEN_COMPTE, lireLienCompte } from '@/lib/lien-compte'
import {
  MESSAGES_COMPTE,
  estErreurDeLien,
  estRefusDuLien,
  messagesErreursNouveauMotDePasse,
  type ErreurClientShopify,
} from '@/lib/erreurs-compte'

// POST { password } : pose le mot de passe choisi sur /reset-password à
// partir du lien Shopify gardé dans le cookie httpOnly (lib/lien-compte).
// Réponse : { accessToken, expiresAt } (le navigateur connecte le client,
// comme après une connexion), ou { messages, lienExpire } avec 400.

export const dynamic = 'force-dynamic'

// ─── Limite : 5 essais / 10 min par IP (sans limite si Upstash absent) ───
let ratelimit: { limit: (key: string) => Promise<{ success: boolean }> } | null = null
if (process.env.UPSTASH_REDIS_REST_URL && !process.env.UPSTASH_REDIS_REST_URL.includes('xxx')) {
  const { Ratelimit } = require('@upstash/ratelimit')
  const { Redis } = require('@upstash/redis')
  ratelimit = new Ratelimit({
    redis: Redis.fromEnv(),
    limiter: Ratelimit.slidingWindow(5, '10 m'),
    prefix: 'ratelimit:mot-de-passe',
  })
}

interface Resultat {
  customerAccessToken: { accessToken: string; expiresAt: string } | null
  customerUserErrors: ErreurClientShopify[]
}

const SANS_CACHE = { 'Cache-Control': 'no-store' }

function refus(messages: string[], lienExpire: boolean, status = 400) {
  const res = NextResponse.json({ messages, lienExpire }, { status, headers: SANS_CACHE })
  if (lienExpire) res.cookies.delete(COOKIE_LIEN_COMPTE)
  return res
}

export async function POST(req: NextRequest) {
  if (ratelimit) {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1'
    const { success } = await ratelimit.limit(ip)
    if (!success) return refus([MESSAGES_COMPTE.tropDeDemandes], false, 429)
  }

  const lien = lireLienCompte(req.cookies.get(COOKIE_LIEN_COMPTE)?.value)
  if (!lien) return refus([MESSAGES_COMPTE.lienExpire], true)

  const body = await req.json().catch(() => null)
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!password) return refus([MESSAGES_COMPTE.motDePasseVide], false)
  // Bornes de Shopify (5 à 40 caractères), vérifiées aussi par lui. Le mot
  // de passe n'est ni gardé ni journalisé : il part tel quel dans la mutation.
  if (password.length > 40) return refus([MESSAGES_COMPTE.motDePasseLong], false)

  let resultat: Resultat | undefined
  try {
    if (lien.type === 'reset') {
      const data = await shopifyFetch<{ customerResetByUrl: Resultat }>(CUSTOMER_RESET_BY_URL, {
        url: lien.url,
        password,
      })
      resultat = data.customerResetByUrl
    } else {
      const data = await shopifyFetch<{ customerActivateByUrl: Resultat }>(CUSTOMER_ACTIVATE_BY_URL, {
        url: lien.url,
        password,
      })
      resultat = data.customerActivateByUrl
    }
  } catch (err) {
    const texte = err instanceof Error ? err.message : String(err)
    console.error('[mot-de-passe] Shopify:', texte)
    // Lien d'un client inconnu ou jeton refusé : Shopify répond parfois par une
    // erreur GraphQL globale (« Client non identifié », texte traduit) au lieu
    // d'une customerUserError. Shopify a répondu : le lien ne sert plus.
    if (estRefusDuLien(texte)) return refus([MESSAGES_COMPTE.lienExpire], true)
    // Panne réseau, HTTP ou limite : le lien reste utilisable, nouvel essai possible.
    const res = refus([MESSAGES_COMPTE.nouveauMotDePasseImpossible], false, 502)
    // Aperçus seulement : le texte de Shopify aide au diagnostic (jamais en prod).
    if (process.env.VERCEL_ENV === 'preview') {
      return NextResponse.json(
        { messages: [MESSAGES_COMPTE.nouveauMotDePasseImpossible], lienExpire: false, detail: texte.slice(0, 300) },
        { status: 502, headers: SANS_CACHE }
      )
    }
    return res
  }

  const erreurs = resultat?.customerUserErrors ?? []
  const jeton = resultat?.customerAccessToken
  if (erreurs.length > 0 || !jeton) {
    return refus(messagesErreursNouveauMotDePasse(erreurs), erreurs.some(estErreurDeLien))
  }

  const res = NextResponse.json(
    { accessToken: jeton.accessToken, expiresAt: jeton.expiresAt },
    { headers: SANS_CACHE }
  )
  // Lien consommé : le cookie ne sert plus.
  res.cookies.delete(COOKIE_LIEN_COMPTE)
  return res
}
