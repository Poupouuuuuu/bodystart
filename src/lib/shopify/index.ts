import { cache } from 'react'
import { availableFirst } from '@/lib/product-order'
import { COFFRETS_TAG, estCoffret } from '@/lib/coffrets'
import { stockBoutique, type VarianteStock } from './stock-boutique'
import { shopifyFetch, shopifyAdminFetch } from './client'
import {
  GET_PRODUCTS,
  GET_PRODUCT_BY_HANDLE,
  GET_FEATURED_PRODUCTS,
  GET_SITEMAP_PRODUCTS,
  GET_COFFRETS,
} from './queries/products'
import {
  GET_COLLECTIONS,
  GET_COLLECTION_BY_HANDLE,
} from './queries/collections'
import {
  CREATE_CART,
  ADD_TO_CART,
  UPDATE_CART,
  REMOVE_FROM_CART,
  GET_CART,
  UPDATE_CART_ATTRIBUTES,
  UPDATE_CART_DISCOUNT_CODES,
  UPDATE_CART_BUYER_IDENTITY,
  ADD_CART_ADDRESS,
  SELECT_CART_DELIVERY,
} from './queries/cart'
import {
  GET_BLOG_ARTICLES,
  GET_ARTICLE_BY_HANDLE,
} from './queries/blog'
import {
  GET_PRODUCT_INVENTORY_BY_LOCATION,
  GET_INVENTORY_FOR_VARIANTS,
} from './queries/inventory'
import type { ShopifyProduct, ShopifyCollection, ShopifyCart, ShopifyBlog, ShopifyArticle } from './types'
import type { CartUserError, CartWarning } from '@/lib/panier-ajout'
import { sansPort, type AdressePanier, type ModeLivraison } from '@/lib/livraison-paiement'
import { computeCardPrice } from '@/lib/product-price'
import { aDesVariantes, variantesVisibles } from '@/lib/variantes-masquees'
import { resumeCarte, type OffresVariantes } from '@/lib/carte-produit'

// ─── PRODUITS ────────────────────────────────────────────────

/**
 * Prix de carte calculé sur toutes les variantes visibles (prixVariantes,
 * variantes masquées écartées : lib/variantes-masquees), puis la liste brute
 * est retirée : les composants client ne reçoivent que le résultat.
 * Idem pour le résumé de carte (format, parfums, « Nouveau », lib/carte-produit) :
 * options et métachamp format restent côté serveur. Sans ces champs (requête
 * qui ne les demande pas), pas de résumé : la carte n'affiche rien de plus.
 */
export function withCardPrice<T extends ShopifyProduct>(p: T, offres?: OffresVariantes | null): T {
  const { prixVariantes, optionsCarte, formatMeta, isGiftCard, ...rest } = p
  const avecResume = optionsCarte !== undefined || formatMeta !== undefined
  const visibles = prixVariantes ? { nodes: variantesVisibles(prixVariantes.nodes) } : undefined
  return {
    ...rest,
    // Seulement si c'en est une : ~110 produits partent dans la charge de /products.
    ...(isGiftCard ? { isGiftCard } : {}),
    cardPrice: computeCardPrice(visibles?.nodes ?? variantesVisibles(p.variants?.nodes ?? [])),
    ...(avecResume ? { carte: resumeCarte({ ...p, prixVariantes: visibles }, new Date(), offres) } : {}),
  } as T
}

/**
 * Fiche produit : variantes masquées retirées (sélecteur de saveurs et
 * formats, lien ?variant=, JSON-LD). La liste n'est jamais vide.
 */
export function sansVariantesMasquees<T extends ShopifyProduct>(p: T): T {
  if (!p.variants?.nodes) return p
  return { ...p, variants: { ...p.variants, nodes: variantesVisibles(p.variants.nodes) } }
}

export async function getProducts(options?: {
  first?: number
  after?: string
  sortKey?: string
  reverse?: boolean
  query?: string
  /** Pastilles « Offerte dès … » des cartes (lib/offres-cartes, côté serveur), lues en même temps que les produits. */
  offres?: Promise<OffresVariantes | null>
}) {
  const [data, offres] = await Promise.all([
    shopifyFetch<{
      products: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null }
        nodes: ShopifyProduct[]
      }
    }>(GET_PRODUCTS, {
      first: options?.first ?? 250,
      after: options?.after ?? null,
      sortKey: options?.sortKey ?? 'BEST_SELLING',
      reverse: options?.reverse ?? false,
      query: options?.query ?? null,
    }),
    options?.offres ?? null,
  ])
  return { ...data.products, nodes: data.products.nodes.filter(aDesVariantes).map((p) => withCardPrice(p, offres)) }
}

export interface SitemapProduct {
  handle: string
  updatedAt: string
  productType: string
  tags: string[]
}

/** Toutes les fiches publiées sur le site (pages de 250, 4 pages au plus). */
export async function getSitemapProducts(): Promise<SitemapProduct[]> {
  const out: SitemapProduct[] = []
  let after: string | null = null
  for (let page = 0; page < 4; page++) {
    const data: {
      products: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null }
        nodes: (SitemapProduct & { variants?: { nodes: { id: string }[] } })[]
      }
    } = await shopifyFetch(GET_SITEMAP_PRODUCTS, { first: 250, after })
    out.push(...data.products.nodes.filter(aDesVariantes).map(({ handle, updatedAt, productType, tags }) => ({ handle, updatedAt, productType, tags })))
    if (!data.products.pageInfo.hasNextPage) break
    after = data.products.pageInfo.endCursor
  }
  return out
}

// cache() (React request memoization) : generateMetadata ET la page appellent
// getProductByHandle avec le même handle dans le même rendu — sans cache(), le
// produit était fetché DEUX FOIS par requête (graphql-request passe par POST,
// la memoization fetch de Next ne s'applique pas). Idem collections/featured.
export const getProductByHandle = cache(async (handle: string) => {
  const data = await shopifyFetch<{ product: ShopifyProduct | null }>(
    GET_PRODUCT_BY_HANDLE,
    { handle }
  )
  return data.product && aDesVariantes(data.product) ? withCardPrice(sansVariantesMasquees(data.product)) : null
})

/**
 * Coffrets de Noël publiés sur le site (tag coffret-noel), du moins cher au
 * plus cher. Mémoïsé : la page lit la même liste pour la metadata et le rendu.
 */
export const getCoffrets = cache(async (): Promise<ShopifyProduct[]> => {
  const data = await shopifyFetch<{ products: { nodes: ShopifyProduct[] } }>(GET_COFFRETS, {
    query: `tag:${COFFRETS_TAG}`,
  })
  return data.products.nodes.filter((p) => estCoffret(p) && aDesVariantes(p))
})

export const getFeaturedProducts = cache(async (): Promise<ShopifyProduct[]> => {
  // 20 meilleures ventes avec composants de bundle (cf. GET_FEATURED_PRODUCTS) :
  // marge pour les marques exclues des blocs automatiques (lib/merchandising).
  // Épuisés en fin de liste : un best-seller en rupture ne doit pas occuper
  // les premières cartes de la home (règle transverse boutique).
  try {
    const data = await shopifyFetch<{ products: { nodes: ShopifyProduct[] } }>(
      GET_FEATURED_PRODUCTS
    )
    return availableFirst(data.products.nodes.filter(aDesVariantes).map((p) => withCardPrice(p)))
  } catch {
    // Sans cles API : section vide (graceful)
    return []
  }
})

// ─── COLLECTIONS ─────────────────────────────────────────────

export async function getCollections(first = 20) {
  const data = await shopifyFetch<{ collections: { nodes: ShopifyCollection[] } }>(
    GET_COLLECTIONS,
    { first }
  )
  return data.collections.nodes
}

export const getCollectionByHandle = cache(async (handle: string, productsFirst = 20) => {
  const data = await shopifyFetch<{ collection: ShopifyCollection | null }>(
    GET_COLLECTION_BY_HANDLE,
    { handle, productsFirst }
  )
  const { collection } = data
  if (!collection?.products) return collection
  return { ...collection, products: { ...collection.products, nodes: collection.products.nodes.filter(aDesVariantes) } }
})

// ─── BLOG ────────────────────────────────────────────────────

export async function getBlogArticles(first = 10): Promise<ShopifyArticle[]> {
  const data = await shopifyFetch<{ blogs: { nodes: ShopifyBlog[] } }>(
    GET_BLOG_ARTICLES,
    { first }
  )
  // Cherche dans tous les blogs du store
  const blog = data.blogs.nodes[0]
  return blog?.articles.nodes ?? []
}

export async function getArticleByHandle(blogHandle: string, articleHandle: string): Promise<ShopifyArticle | null> {
  const data = await shopifyFetch<{ blog: { articleByHandle: ShopifyArticle | null } | null }>(
    GET_ARTICLE_BY_HANDLE,
    { blogHandle, articleHandle }
  )
  return data.blog?.articleByHandle ?? null
}

// ─── CART ────────────────────────────────────────────────────

/** Réponse d'une mutation d'ajout : le panier (null si Shopify refuse tout),
 *  ses erreurs et ses alertes de stock. À lire avec `bilanAjout` (lib/panier-ajout). */
export interface ResultatAjoutPanier {
  cart: ShopifyCart | null
  userErrors: CartUserError[]
  warnings: CartWarning[]
}

export async function createCart(
  lines?: { merchandiseId: string; quantity: number }[],
  attributes: { key: string; value: string }[] = []
): Promise<ResultatAjoutPanier> {
  const data = await shopifyFetch<{
    cartCreate: { cart: ShopifyCart | null; userErrors?: CartUserError[]; warnings?: CartWarning[] }
  }>(CREATE_CART, { lines: lines ?? [], attributes })
  return {
    cart: sansPort(data.cartCreate.cart),
    userErrors: data.cartCreate.userErrors ?? [],
    warnings: data.cartCreate.warnings ?? [],
  }
}

export async function addToCart(
  cartId: string,
  lines: { merchandiseId: string; quantity: number; attributes?: { key: string; value: string }[] }[]
): Promise<ResultatAjoutPanier> {
  const data = await shopifyFetch<{
    cartLinesAdd: { cart: ShopifyCart | null; userErrors?: CartUserError[]; warnings?: CartWarning[] }
  }>(ADD_TO_CART, { cartId, lines })
  return {
    cart: sansPort(data.cartLinesAdd.cart),
    userErrors: data.cartLinesAdd.userErrors ?? [],
    warnings: data.cartLinesAdd.warnings ?? [],
  }
}

export async function updateCartLine(
  cartId: string,
  lines: { id: string; quantity: number; merchandiseId?: string; attributes?: { key: string; value: string }[] }[]
): Promise<{ cart: ShopifyCart | null; userErrors: { field: string[] | null; message: string }[] }> {
  const data = await shopifyFetch<{
    cartLinesUpdate: {
      cart: ShopifyCart | null
      userErrors?: { field: string[] | null; message: string }[]
    }
  }>(UPDATE_CART, { cartId, lines })
  return {
    cart: sansPort(data.cartLinesUpdate.cart),
    userErrors: data.cartLinesUpdate.userErrors ?? [],
  }
}

export async function removeFromCart(cartId: string, lineIds: string[]) {
  const data = await shopifyFetch<{ cartLinesRemove: { cart: ShopifyCart } }>(
    REMOVE_FROM_CART,
    { cartId, lineIds }
  )
  return sansPort(data.cartLinesRemove.cart)
}

export async function updateCartBuyerIdentity(
  cartId: string,
  buyerIdentity: { customerAccessToken?: string | null; email?: string | null; preferences?: { delivery: { deliveryMethod: ModeLivraison[] } } }
) {
  const data = await shopifyFetch<{
    cartBuyerIdentityUpdate: { cart: ShopifyCart | null; userErrors: { field: string[] | null; message: string }[] }
  }>(UPDATE_CART_BUYER_IDENTITY, { cartId, buyerIdentity })
  const errs = data.cartBuyerIdentityUpdate.userErrors
  if (errs?.length) throw new Error(errs.map((e) => e.message).join(' | '))
  return sansPort(data.cartBuyerIdentityUpdate.cart)
}

type ReponsePanier = { cart: ShopifyCart | null; userErrors: { message: string }[] }
function panierDe(r: ReponsePanier): ShopifyCart | null {
  if (r.userErrors.length > 0) throw new Error(r.userErrors.map((e) => e.message).join(' | '))
  return sansPort(r.cart)
}

/** Adresse de livraison du panier : elle fait apparaître les modes de livraison. */
export async function addCartAddress(cartId: string, adresse: AdressePanier): Promise<ShopifyCart | null> {
  // L'adresse recopiée du compte y est déjà : à usage unique, pour ne pas la créer en double.
  const addresses = [{ selected: true, ...(adresse.address1 ? { oneTimeUse: true } : {}), address: { deliveryAddress: adresse } }]
  return panierDe((await shopifyFetch<{ cartDeliveryAddressesAdd: ReponsePanier }>(ADD_CART_ADDRESS, { cartId, addresses })).cartDeliveryAddressesAdd)
}

export async function selectCartDelivery(cartId: string, choix: { deliveryGroupId: string; deliveryOptionHandle: string }[]): Promise<ShopifyCart | null> {
  return panierDe((await shopifyFetch<{ cartSelectedDeliveryOptionsUpdate: ReponsePanier }>(SELECT_CART_DELIVERY, { cartId, choix })).cartSelectedDeliveryOptionsUpdate)
}

export async function getCart(cartId: string) {
  const data = await shopifyFetch<{ cart: ShopifyCart | null }>(
    GET_CART,
    { cartId }
  )
  return sansPort(data.cart)
}

export async function updateCartAttributes(
  cartId: string,
  attributes: { key: string; value: string }[]
) {
  const data = await shopifyFetch<{ cartAttributesUpdate: { cart: ShopifyCart } }>(
    UPDATE_CART_ATTRIBUTES,
    { cartId, attributes }
  )
  return sansPort(data.cartAttributesUpdate.cart)
}

export async function updateCartDiscountCodes(
  cartId: string,
  discountCodes: string[]
) {
  const data = await shopifyFetch<{
    cartDiscountCodesUpdate: {
      cart: ShopifyCart
      userErrors: { field: string[]; message: string }[]
    }
  }>(UPDATE_CART_DISCOUNT_CODES, { cartId, discountCodes })
  const userErrors = data.cartDiscountCodesUpdate.userErrors
  if (userErrors.length > 0) {
    throw new Error(
      `[updateCartDiscountCodes] ${userErrors.map((e) => e.message).join(' | ')}`
    )
  }
  return sansPort(data.cartDiscountCodesUpdate.cart)
}

// ─── INVENTORY (Admin API — server-only) ─────────────────────

interface AdminInventoryLevel {
  location: { id: string }
  quantities: { name: string; quantity: number }[]
}

interface AdminVariantNode {
  id: string
  title: string
  inventoryItem: {
    id: string
    inventoryLevels: { nodes: AdminInventoryLevel[] }
  }
}

export async function getProductInventoryByLocation(
  productId: string,
  locationId: string
): Promise<{ variantId: string; title: string; available: number }[]> {
  const data = await shopifyAdminFetch<{
    product: { variants: { nodes: VarianteStock[] } } | null
  }>(GET_PRODUCT_INVENTORY_BY_LOCATION, { productId })

  if (!data.product) return []

  return data.product.variants.nodes.map((variant) => ({
    variantId: variant.id,
    title: variant.title,
    available: stockBoutique(variant, locationId),
  }))
}

export async function getInventoryForVariants(
  variantIds: string[],
  locationId: string
): Promise<Record<string, number>> {
  const data = await shopifyAdminFetch<{
    nodes: (AdminVariantNode | null)[]
  }>(GET_INVENTORY_FOR_VARIANTS, { variantIds })

  const result: Record<string, number> = {}
  for (const node of data.nodes) {
    if (!node) continue
    const level = node.inventoryItem.inventoryLevels.nodes.find(
      (l) => l.location.id === locationId
    )
    result[node.id] = level?.quantities.find((q) => q.name === 'available')?.quantity ?? 0
  }
  return result
}
