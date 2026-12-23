/**
 * Lecture du catalogue pour les deux flux Google, puis construction
 * (lib/google-feed, pure et testée).
 *
 * - Source : Admin API (statut ACTIVE, hors `exclu-google`), paginée. Le
 *   code-barres n'existe pas dans l'API Storefront.
 * - Présence et disponibilité : API Storefront (publié sur BodyStart Site,
 *   emplacements des ventes en ligne). Le stock Admin additionne les dépôts.
 */
import { shopifyAdminFetch } from '@/lib/shopify/client'
import { buildGoogleFeedXml, EXCLUDE_TAG, type FeedProduct, type FeedVariant } from '@/lib/google-feed'
import { etatEnLigne } from '@/lib/shopify/disponibilite'
import { CHAMP_MASQUE } from '@/lib/variantes-masquees'

const FEED_QUERY = `
  query GoogleFeedProducts($cursor: String) {
    products(first: 50, after: $cursor, query: "status:active -tag:'${EXCLUDE_TAG}'") {
      pageInfo { hasNextPage endCursor }
      nodes {
        id
        title
        handle
        descriptionHtml
        vendor
        productType
        tags
        format: metafield(namespace: "custom", key: "format") { value }
        reserve: metafield(namespace: "seo", key: "hidden") { value }
        featuredImage { url }
        images(first: 11) { nodes { url } }
        variants(first: 100) {
          nodes {
            id
            title
            selectedOptions { name value }
            sku
            barcode
            price
            compareAtPrice
            requiresComponents
            sellableOnlineQuantity
            ${CHAMP_MASQUE}
            image { url }
          }
        }
      }
    }
  }
`

type AdminProduct = Omit<FeedProduct, 'variants' | 'publieSurLeSite'> & { variants: { nodes: Omit<FeedVariant, 'availableForSale'>[] } }

interface FeedQueryResponse {
  products: {
    pageInfo: { hasNextPage: boolean; endCursor: string | null }
    nodes: AdminProduct[]
  }
}

async function lireCatalogue(): Promise<FeedProduct[]> {
  const all: AdminProduct[] = []
  let cursor: string | null = null
  // Garde-fou : 40 pages × 50 = 2000 produits max (catalogue actuel ~112)
  for (let page = 0; page < 40; page++) {
    const data: FeedQueryResponse = await shopifyAdminFetch<FeedQueryResponse>(FEED_QUERY, { cursor })
    all.push(...data.products.nodes)
    if (!data.products.pageInfo.hasNextPage) break
    cursor = data.products.pageInfo.endCursor
  }
  const etat = await etatEnLigne(all.flatMap((p) => p.variants.nodes.map((v) => v.id)))
  return all.map((p) => ({
    ...p,
    publieSurLeSite: p.variants.nodes.some((v) => etat[v.id]?.publiee === true),
    variants: { nodes: p.variants.nodes.map((v) => ({ ...v, availableForSale: etat[v.id]?.disponible === true })) },
  }))
}

export async function fluxGoogle() {
  return buildGoogleFeedXml(await lireCatalogue(), process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bodystart-nutrition.fr')
}

export const reponseXml = (xml: string) =>
  new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } })
