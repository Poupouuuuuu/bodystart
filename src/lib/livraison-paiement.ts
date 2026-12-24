// Mode de livraison choisi dans le panier, coché d'avance au paiement Shopify
// (24/12/2026). Sans ça, Shopify coche le moins cher, et le domicile quand tout
// est offert. Né de #2409 (point relais au panier, Colissimo payé), réglée par
// Shop Pay : rien ne garantit que Shop Pay, Apple Pay ou PayPal reprennent ce
// choix. Avant chaque envoi, comparer `_reception` et le mode payé.
//
// Vérifié sur de vrais paniers : le pays suffit (aucune adresse demandée) ; le
// choix tient si l'adresse ou un article change, mais Shopify l'oublie quand le
// tarif change (passage des 85 €, code). D'où un contrôle à chaque départ.
import type { Reception } from './mondialRelay'
import type { ShopifyCart } from './shopify/types'

type Groupe = NonNullable<ShopifyCart['deliveryGroups']>['nodes'][number]
export type ModeLivraison = 'PICK_UP' | 'SHIPPING'

export interface AdressePanier {
  countryCode: 'FR'
  firstName?: string
  lastName?: string
  address1?: string
  address2?: string
  city?: string
  zip?: string
  phone?: string
}

/** Noms des tarifs dans Shopify : « Point relais – Mondial Relay », « Domicile – Colissimo ». */
const TARIF: Record<Exclude<Reception, 'retrait'>, RegExp> = { relais: /relais/i, domicile: /domicile|colissimo/i }

const groupes = (cart: ShopifyCart): Groupe[] => cart.deliveryGroups?.nodes ?? []
const enRetrait = (cart: ShopifyCart) => !!cart.buyerIdentity?.preferences?.delivery?.deliveryMethod?.includes('PICK_UP')

/** Le paiement cochera-t-il déjà ce mode ? Rien de choisi : rien à cocher. */
export function livraisonPrete(cart: ShopifyCart, reception: Reception | null): boolean {
  if (!reception) return true
  if (reception === 'retrait') return enRetrait(cart)
  return !enRetrait(cart) && groupes(cart).length > 0 && groupes(cart).every((g) => TARIF[reception].test(g.selectedDeliveryOption?.title ?? ''))
}

export interface ActionsLivraison {
  ajouterAdresse: (cartId: string, adresse: AdressePanier) => Promise<ShopifyCart | null>
  choisir: (cartId: string, choix: { deliveryGroupId: string; deliveryOptionHandle: string }[]) => Promise<ShopifyCart | null>
  /** Garde l'e-mail et le compte du client : une mise à jour incomplète les efface. */
  changerMode: (cart: ShopifyCart, mode: ModeLivraison) => Promise<ShopifyCart | null>
}

/** Pose le choix du panier chez Shopify. Rend le panier à jour ; lève si Shopify ne répond pas. */
export async function cocherLeChoix(cart: ShopifyCart, reception: Reception | null, adresse: AdressePanier, actions: ActionsLivraison): Promise<ShopifyCart> {
  let c = cart
  if (!reception || livraisonPrete(c, reception)) return c
  if (reception === 'retrait') return (await actions.changerMode(c, 'PICK_UP')) ?? c
  if (enRetrait(c)) c = (await actions.changerMode(c, 'SHIPPING')) ?? c
  if (groupes(c).length === 0) c = (await actions.ajouterAdresse(c.id, adresse)) ?? c
  const choix = groupes(c).flatMap((g) => {
    const o = g.deliveryOptions.find((x) => TARIF[reception].test(x.title ?? ''))
    return o && o.handle !== g.selectedDeliveryOption?.handle ? [{ deliveryGroupId: g.id, deliveryOptionHandle: o.handle }] : []
  })
  return choix.length > 0 ? ((await actions.choisir(c.id, choix)) ?? c) : c
}

/** L'adresse du client connecté si elle est complète (il la retrouve au paiement), sinon le pays seul. */
export function adressePourPanier(
  client: { firstName?: string | null; lastName?: string | null; defaultAddress?: { address1: string; address2: string | null; city: string; zip: string; country: string; phone: string | null } | null } | null | undefined
): AdressePanier {
  const a = client?.defaultAddress
  if (!a?.address1?.trim() || !a.city?.trim() || !/^\d{5}$/.test(a.zip?.trim() ?? '') || !/^(france|fr)$/i.test(a.country?.trim() ?? '')) return { countryCode: 'FR' }
  return {
    countryCode: 'FR',
    address1: a.address1,
    city: a.city,
    zip: a.zip.trim(),
    ...(a.address2 ? { address2: a.address2 } : {}),
    ...(client?.firstName ? { firstName: client.firstName } : {}),
    ...(client?.lastName ? { lastName: client.lastName } : {}),
    ...(a.phone?.startsWith('+') ? { phone: a.phone } : {}),
  }
}

/** Une fois un mode posé, Shopify ajoute le port au total : le tiroir l'affiche à part, comme avant. */
export function sansPort<T extends ShopifyCart | null>(cart: T): T {
  if (!cart) return cart
  const port = groupes(cart).reduce((s, g) => s + Number(g.selectedDeliveryOption?.estimatedCost.amount ?? 0), 0)
  if (!port) return cart
  const total = Math.max(0, Math.round((Number(cart.cost.totalAmount.amount) - port) * 100) / 100)
  return { ...cart, cost: { ...cart.cost, totalAmount: { ...cart.cost.totalAmount, amount: total.toFixed(2) } } }
}
