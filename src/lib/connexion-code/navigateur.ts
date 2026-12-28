// Côté navigateur : la page ne voit jamais les jetons, elle passe par
// /api/compte. Mêmes formes de réponse que lib/shopify/customer.
import type { AddressInput, Customer, CustomerError } from '@/lib/shopify/customer'
import { clearStoredToken } from '@/lib/shopify/customer'
import type { ShopifyCart } from '@/lib/shopify/types'
import type { ModePaiement } from '@/lib/retrait'
import { COOKIE_CONNECTE } from './config'

const PANNE = "Ça n'a pas marché. Vérifie ta connexion et réessaie."
const EXPIREE = 'Ta session a expiré. Reconnecte-toi.'
const PANIER_LIE = 'bs-panier-lie'

const estConnecte = () => document.cookie.split('; ').includes(`${COOKIE_CONNECTE}=1`)

const envoyer = (chemin: string, method: string, corps: unknown) =>
  fetch(chemin, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })

/** Le compte, ou null pour un visiteur (sans appel). Panne : erreur. */
export async function lireMoi(): Promise<{ customer: Customer; lien: string } | null> {
  // Ancienne connexion par mot de passe : son jeton était lisible par la page, on l'efface.
  clearStoredToken()
  if (!estConnecte()) return null
  const res = await fetch('/api/compte/moi', { cache: 'no-store' })
  if (res.status === 401) return null
  if (!res.ok) throw new Error(`compte indisponible (${res.status})`)
  return res.json()
}

async function modifier(chemin: string, method: string, corps: unknown): Promise<{ errors: CustomerError[] }> {
  const erreur = (message: string) => ({ errors: [{ code: 'COMPTE', field: [], message }] })
  try {
    const res = await envoyer(chemin, method, corps)
    if (res.status === 401) return erreur(EXPIREE)
    if (!res.ok) return erreur(PANNE)
    const { messages } = (await res.json()) as { messages: string[] }
    return { errors: messages.map((message) => ({ code: 'COMPTE', field: [], message })) }
  } catch {
    return erreur(PANNE)
  }
}

export const creerAdresse = (adresse: AddressInput) => modifier('/api/compte/adresses', 'POST', { adresse })
export const modifierAdresse = (id: string, adresse: AddressInput) => modifier('/api/compte/adresses', 'PATCH', { id, adresse })
export const adresseParDefaut = (id: string) => modifier('/api/compte/adresses', 'PATCH', { id, defaut: true })
export const supprimerAdresse = (id: string) => modifier('/api/compte/adresses', 'DELETE', { id })
export const modifierNom = (nom: { firstName: string; lastName: string }) => modifier('/api/compte/moi', 'PATCH', nom)

/** Rattache le panier au compte, une fois par panier, par jeton et par adresse par défaut. Null : rien à changer. */
export async function lierPanier(cartId: string, lien: string, mode: ModePaiement): Promise<ShopifyCart | null> {
  const cle = `${cartId}|${lien}`
  try {
    if (localStorage.getItem(PANIER_LIE) === cle) return null
  } catch {}
  const cart = await preparerPanier(cartId, mode)
  try {
    localStorage.setItem(PANIER_LIE, cle)
  } catch {}
  return cart
}

/** Ferme la session ici puis chez Shopify, qui ramène à l'accueil. */
export async function seDeconnecter(): Promise<void> {
  let cartId: string | null = null
  try {
    cartId = localStorage.getItem('body-start-cart-id')
    localStorage.removeItem(PANIER_LIE)
  } catch {}
  const res = await envoyer('/api/compte/deconnexion', 'POST', { cartId })
  if (!res.ok) throw new Error('déconnexion refusée')
  const { url } = (await res.json()) as { url: string }
  window.location.assign(url)
  // La page change : ne rien faire d'autre d'ici là.
  await new Promise(() => {})
}

/** Onglet voulu, adresse par défaut et compte posés sur le panier, côté serveur. */
export async function preparerPanier(cartId: string, mode: ModePaiement): Promise<ShopifyCart | null> {
  const res = await envoyer('/api/compte/panier', 'POST', { cartId, mode })
  if (!res.ok) throw new Error(`panier non préparé (${res.status})`)
  return ((await res.json()) as { cart: ShopifyCart | null }).cart
}

/**
 * Lien de paiement d'un client connecté. `sso=silent` (Shopify) : le paiement reprend
 * la session ouverte chez eux par le code reçu par e-mail. Session finie : paiement
 * de visiteur, avec l'adresse déjà posée sur le panier.
 */
export function avecCompte(lien: string): string {
  try {
    const url = new URL(lien)
    url.searchParams.set('sso', 'silent')
    return url.toString()
  } catch {
    return lien
  }
}
