// Lecture et écriture du compte chez Shopify (Customer Account API), rendues
// dans la forme que l'espace client utilise déjà. Testé dans
// compte-shopify.test.ts.
import type { CommandeCompte, Montant } from '@/lib/compte'
import { shopifyFetch, SHOPIFY_API_VERSION } from '@/lib/shopify/client'
import type { AddressInput, Customer, CustomerAddress } from '@/lib/shopify/customer'
import { AGENT } from './oauth'

const API = `https://shopify.com/103076790614/account/customer/api/${SHOPIFY_API_VERSION}/graphql`

export class SessionExpiree extends Error {}

export async function compteFetch<T>(jeton: string, query: string, variables?: Record<string, unknown>): Promise<T> {
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: jeton, 'User-Agent': AGENT },
    body: JSON.stringify({ query, variables }),
    cache: 'no-store',
  })
  if (res.status === 401) throw new SessionExpiree('jeton refusé')
  // `errors` est une liste, ou un simple texte quand Shopify refuse l'appel.
  const j = (await res.json().catch(() => null)) as { data?: T; errors?: unknown } | null
  if (!res.ok || !j?.data || j.errors) {
    throw new Error(`compte Shopify : HTTP ${res.status} ${j?.errors ? JSON.stringify(j.errors).slice(0, 300) : ''}`)
  }
  return j.data
}

const ADRESSE = 'id address1 address2 city zip country phoneNumber name'
const MONTANT = '{ amount currencyCode }'

export const LIRE_IDENTITE = `query Identite {
  customer { id firstName lastName creationDate emailAddress { emailAddress } phoneNumber { phoneNumber } }
}`

export const LIRE_COMPTE = `query Compte {
  customer {
    id firstName lastName creationDate
    emailAddress { emailAddress }
    phoneNumber { phoneNumber }
    defaultAddress { ${ADRESSE} }
    addresses(first: 10) { nodes { ${ADRESSE} } }
    orders(first: 20, sortKey: PROCESSED_AT, reverse: true) {
      nodes {
        id number processedAt cancelledAt financialStatus fulfillmentStatus requiresShipping
        totalPrice ${MONTANT} totalRefunded ${MONTANT} totalShipping ${MONTANT}
        shippingDiscountAllocations { allocatedAmount ${MONTANT} }
        shippingAddress { city }
        fulfillments(first: 5) { nodes { status latestShipmentStatus isPickedUp trackingInformation { company number url } } }
        lineItems(first: 20) {
          nodes {
            title variantTitle variantId quantity refundableQuantity
            price ${MONTANT}
            discountAllocations { allocatedAmount ${MONTANT} }
            image { url altText width height }
          }
        }
      }
    }
  }
}`

/** Disponibilité et adresse des produits achetés : Shopify ne les donne pas avec la commande. */
export const LIRE_VARIANTES = `query VariantesAchetees($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on ProductVariant {
      id title availableForSale
      image { url altText width height }
      price { amount currencyCode }
      product { handle isGiftCard }
    }
  }
}`

export const CREER_ADRESSE = `mutation CreerAdresse($address: CustomerAddressInput!) {
  customerAddressCreate(address: $address) { customerAddress { id } userErrors { code field message } }
}`
export const MODIFIER_ADRESSE = `mutation ModifierAdresse($id: ID!, $address: CustomerAddressInput, $defaut: Boolean) {
  customerAddressUpdate(addressId: $id, address: $address, defaultAddress: $defaut) { customerAddress { id } userErrors { code field message } }
}`
export const SUPPRIMER_ADRESSE = `mutation SupprimerAdresse($id: ID!) {
  customerAddressDelete(addressId: $id) { deletedAddressId userErrors { code field message } }
}`
export const MODIFIER_NOM = `mutation ModifierNom($input: CustomerUpdateInput!) {
  customerUpdate(input: $input) { customer { id } userErrors { code field message } }
}`

interface AdresseShopify {
  id: string
  address1: string | null
  address2: string | null
  city: string | null
  zip: string | null
  country: string | null
  phoneNumber: string | null
  name: string | null
}
export interface IdentiteShopify {
  id: string
  firstName: string | null
  lastName: string | null
  creationDate: string
  emailAddress: { emailAddress: string | null } | null
  phoneNumber: { phoneNumber: string } | null
}
type Remise = { allocatedAmount: Montant }
interface LigneShopify {
  title: string
  variantTitle: string | null
  variantId: string | null
  quantity: number
  refundableQuantity: number
  price: Montant | null
  discountAllocations: Remise[]
  image: { url: string; altText: string | null; width: number; height: number } | null
}
interface CommandeShopify {
  id: string
  number: number
  processedAt: string
  cancelledAt: string | null
  financialStatus: string | null
  fulfillmentStatus: string
  requiresShipping: boolean
  totalPrice: Montant
  totalRefunded: Montant
  totalShipping: Montant
  shippingDiscountAllocations: Remise[]
  shippingAddress: { city: string | null } | null
  fulfillments: {
    nodes: {
      status: string | null
      latestShipmentStatus: string | null
      isPickedUp: boolean
      trackingInformation: { company: string | null; number: string | null; url: string | null }[]
    }[]
  }
  lineItems: { nodes: LigneShopify[] }
}
export interface CompteShopify extends IdentiteShopify {
  defaultAddress: AdresseShopify | null
  addresses: { nodes: AdresseShopify[] }
  orders: { nodes: CommandeShopify[] }
}
export interface VarianteAchetee {
  id: string
  title: string
  availableForSale: boolean
  image: LigneShopify['image']
  price: Montant
  product: { handle: string; isGiftCard?: boolean } | null
}

const versAdresse = (a: AdresseShopify): CustomerAddress => ({
  id: a.id,
  address1: a.address1 ?? '',
  address2: a.address2,
  city: a.city ?? '',
  zip: a.zip ?? '',
  country: a.country ?? '',
  phone: a.phoneNumber,
  name: a.name ?? undefined,
})

export const versIdentite = (c: IdentiteShopify) => ({
  id: c.id,
  email: c.emailAddress?.emailAddress ?? '',
  firstName: c.firstName ?? '',
  lastName: c.lastName ?? '',
  phone: c.phoneNumber?.phoneNumber ?? null,
  createdAt: c.creationDate,
})

export function versCommande(o: CommandeShopify, variantes: Map<string, VarianteAchetee>): CommandeCompte {
  // Une commande sans adresse mais avec un produit à remettre se récupère au comptoir.
  const retrait = o.requiresShipping && !o.shippingAddress
  const envois = o.fulfillments.nodes.filter((f) => f.status === 'SUCCESS')
  return {
    id: o.id,
    orderNumber: o.number,
    processedAt: o.processedAt,
    canceledAt: o.cancelledAt,
    financialStatus: o.financialStatus ?? '',
    fulfillmentStatus: o.fulfillmentStatus,
    currentTotalPrice: o.totalPrice,
    totalPrice: o.totalPrice,
    totalRefunded: o.totalRefunded,
    totalShippingPrice: o.totalShipping,
    shippingDiscountAllocations: o.shippingDiscountAllocations,
    shippingAddress: o.shippingAddress,
    retrait,
    livree: !retrait && envois.length > 0 && envois.every((f) => f.latestShipmentStatus === 'DELIVERED'),
    successfulFulfillments: envois.map((f) => ({
      trackingCompany: f.trackingInformation[0]?.company ?? null,
      trackingInfo: f.trackingInformation.map(({ number, url }) => ({ number, url })),
    })),
    lineItems: {
      nodes: o.lineItems.nodes.map((l) => {
        const v = l.variantId ? variantes.get(l.variantId) : undefined
        return {
          title: l.title,
          quantity: l.quantity,
          currentQuantity: l.refundableQuantity,
          originalTotalPrice: l.price ? { ...l.price, amount: (Math.round(parseFloat(l.price.amount) * 100 * l.quantity) / 100).toFixed(2) } : undefined,
          discountAllocations: l.discountAllocations,
          // Retiré du site : pas de rachat, mais la photo et le parfum de l'achat restent.
          variant: v ? { ...v, title: l.variantTitle ?? v.title, image: l.image ?? v.image } : null,
          ...(v ? {} : { photo: l.image, choix: l.variantTitle }),
        }
      }),
    },
  }
}

export async function lireIdentite(jeton: string) {
  const { customer } = await compteFetch<{ customer: IdentiteShopify }>(jeton, LIRE_IDENTITE)
  return versIdentite(customer)
}

export async function lireCompte(jeton: string): Promise<Customer> {
  const { customer: c } = await compteFetch<{ customer: CompteShopify }>(jeton, LIRE_COMPTE)
  const ids = [...new Set(c.orders.nodes.flatMap((o) => o.lineItems.nodes.flatMap((l) => (l.variantId ? [l.variantId] : []))))]
  let variantes = new Map<string, VarianteAchetee>()
  if (ids.length) {
    try {
      const { nodes } = await shopifyFetch<{ nodes: (VarianteAchetee | null)[] }>(LIRE_VARIANTES, { ids: ids.slice(0, 250) })
      variantes = new Map(nodes.flatMap((v) => (v?.id ? [[v.id, v] as const] : [])))
    } catch (err) {
      // Sans elles, les achats s'affichent quand même, sans bouton de rachat.
      console.warn('[compte] produits achetés illisibles :', err)
    }
  }
  return {
    ...versIdentite(c),
    defaultAddress: c.defaultAddress ? versAdresse(c.defaultAddress) : null,
    addresses: { nodes: c.addresses.nodes.map(versAdresse) },
    orders: { nodes: c.orders.nodes.map((o) => versCommande(o, variantes)) },
  }
}

const PAYS: Record<string, string> = { france: 'FR', belgique: 'BE', belgium: 'BE', luxembourg: 'LU', suisse: 'CH', switzerland: 'CH', monaco: 'MC' }

/** Pays inconnu : on ne l'envoie pas, Shopify garde celui de l'adresse. */
export function versAdresseShopify(a: Partial<AddressInput>): Record<string, string> {
  const pays = PAYS[(a.country ?? '').trim().toLowerCase()]
  const champs: Record<string, string | undefined> = {
    firstName: a.firstName,
    lastName: a.lastName,
    company: a.company,
    address1: a.address1,
    address2: a.address2,
    city: a.city,
    zip: a.zip,
    phoneNumber: a.phone || undefined,
    countryCode: pays,
  }
  return Object.fromEntries(Object.entries(champs).filter((e): e is [string, string] => typeof e[1] === 'string'))
}

const MESSAGES: Record<string, string> = {
  PHONE_NUMBER_NOT_VALID: "Le téléphone de cette adresse n'est pas valable.",
  CUSTOMER_ADDRESS_ALREADY_EXISTS: 'Cette adresse est déjà enregistrée.',
  DELETING_CUSTOMER_DEFAULT_ADDRESS_NOT_ALLOWED: "C'est ton adresse par défaut. Choisis-en une autre par défaut avant de la supprimer.",
  TOO_LONG: 'Un des champs est trop long.',
  CONTAINS_HTML_TAGS: 'Un des champs contient des caractères refusés.',
}

/** Message en français pour une erreur Shopify ; jamais le texte anglais. */
export const messageErreurCompte = (e: { code?: string | null }) =>
  MESSAGES[e.code ?? ''] ?? "Ça n'a pas été enregistré. Vérifie les champs et réessaie."
