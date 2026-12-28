// Paiement prérempli du client connecté (28/12/2026) : son compte et son adresse par
// défaut. Côté serveur : l'adresse ne passe jamais par la page ni par un journal.
//
// Règles de Shopify relevées sur de vrais paniers :
// - une adresse hors de France vide les prix du panier et retire les codes : on n'en
//   pose jamais ;
// - tant que le mode est « Expédier », l'adresse ajoute les frais de port au total
//   du panier : le tiroir calcule le sien sans eux (lib/panier-affichage).
import type { ModePaiement } from '@/lib/retrait'
import { updateCartBuyerIdentity } from '@/lib/shopify'
import { shopifyFetch } from '@/lib/shopify/client'
import { PREREMPLIR_PANIER } from '@/lib/shopify/queries/cart'
import type { ShopifyCart } from '@/lib/shopify/types'
import { compteFetch } from './compte-shopify'

export const LIRE_POUR_PAIEMENT = `query PourPaiement {
  customer {
    firstName lastName emailAddress { emailAddress } phoneNumber { phoneNumber }
    defaultAddress { firstName lastName company address1 address2 city zip countryCode phoneNumber }
  }
}`

type Texte = string | null
interface ClientPaiement {
  firstName: Texte
  lastName: Texte
  emailAddress: { emailAddress: Texte } | null
  phoneNumber: { phoneNumber: Texte } | null
  defaultAddress: Record<'firstName' | 'lastName' | 'company' | 'address1' | 'address2' | 'city' | 'zip' | 'countryCode' | 'phoneNumber', Texte> | null
}
/** Adresse par défaut, pour le panier ; null si elle est incomplète ou hors de France. */
export function adresseDuPanier(c: ClientPaiement): Record<string, string> | null {
  const a = c.defaultAddress
  if (!a || a.countryCode !== 'FR' || !a.address1?.trim() || !a.zip?.trim() || !a.city?.trim()) return null
  const champs = {
    firstName: a.firstName || c.firstName,
    lastName: a.lastName || c.lastName,
    company: a.company,
    address1: a.address1,
    address2: a.address2,
    zip: a.zip,
    city: a.city,
    countryCode: 'FR',
    phone: a.phoneNumber || c.phoneNumber?.phoneNumber,
  }
  return Object.fromEntries(Object.entries(champs).filter((e): e is [string, string] => !!e[1]?.trim()))
}

interface Reponse {
  cartDeliveryAddressesReplace: { userErrors: { code: string | null }[] }
  cartBuyerIdentityUpdate: { cart: ShopifyCart | null; userErrors: { code: string | null; message: string }[] }
}

async function poser(cartId: string, adresse: Record<string, string> | null, buyerIdentity: Record<string, unknown>) {
  const r = await shopifyFetch<Reponse>(PREREMPLIR_PANIER, {
    cartId,
    adresses: adresse ? [{ selected: true, oneTimeUse: true, address: { deliveryAddress: adresse } }] : [],
    buyerIdentity,
  })
  const refus = r.cartDeliveryAddressesReplace.userErrors
  if (refus.length) console.warn('[paiement] adresse non posée :', refus.map((e) => e.code).join(', '))
  const { cart, userErrors } = r.cartBuyerIdentityUpdate
  if (userErrors.length) throw new Error(`panier non rattaché : ${userErrors.map((e) => e.code).join(', ')}`)
  return cart
}

/** Rattache le panier au compte et le prépare pour le paiement. Un ennui avec l'adresse : le compte seul, comme avant. */
export async function preremplirPanier(jeton: string, cartId: string, mode?: ModePaiement): Promise<ShopifyCart | null> {
  const { customer } = await compteFetch<{ customer: ClientPaiement }>(jeton, LIRE_POUR_PAIEMENT)
  const adresse = adresseDuPanier(customer)
  const email = customer.emailAddress?.emailAddress
  const compte = { customerAccessToken: jeton, ...(email ? { email } : {}) }
  try {
    return await poser(cartId, adresse, { ...compte, ...(mode ? { preferences: { delivery: { deliveryMethod: [mode], coordinates: null } } } : {}) })
  } catch {
    return updateCartBuyerIdentity(cartId, { ...compte, ...(mode ? { preferences: { delivery: { deliveryMethod: [mode] } } } : {}) })
  }
}

/** Déconnexion : ni compte ni adresse sur le panier d'un appareil partagé. */
export const detacherPanier = (cartId: string) =>
  poser(cartId, null, { customerAccessToken: null, email: null, preferences: { delivery: { deliveryMethod: ['SHIPPING'], coordinates: null } } })
