// Client GraphQL Shopify minimal, basé sur `fetch`.
//
// PERF (2026-09-05) : `graphql-request` embarquait le paquet `graphql`
// (analyseur, schéma, polyfills core-js) dans le bundle client — ~17 Ko gzip
// chargés sur TOUTES les pages via CartContext → lib/shopify. Une requête
// Storefront, c'est un POST JSON { query, variables } : pas besoin de plus.
// Même contrat qu'avant : renvoie `data`, lève une Error si HTTP non-OK ou si
// la réponse contient `errors` (comportement de graphql-request conservé).

import { porteOrdre } from '../ordre-rendu-porte'

const domain = process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN
const storefrontAccessToken = process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN
const adminAccessToken = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN

if (!domain || !storefrontAccessToken) {
  console.warn(
    "[Shopify] Variables d'environnement manquantes. Copie .env.local.example en .env.local et remplis les valeurs."
  )
}

// Version d'API Shopify par défaut (Storefront et Admin), épinglée le 08/10/2026.
// Avant : 2024-04, plus supportée ; Shopify servait à la place la plus ancienne
// version encore supportée (2025-10), qui change en silence chaque trimestre.
// 2026-10 est supportée au moins jusqu'en octobre 2027 : la remonter avant,
// en revalidant toutes les requêtes contre le nouveau schéma (voir la PR).
// Quelques appels épinglent leur propre version (jeu de la roue, politiques).
export const SHOPIFY_API_VERSION = '2026-10'

const STOREFRONT_URL = `https://${domain}/api/${SHOPIFY_API_VERSION}/graphql.json`
const storefrontUrl = (apiVersion?: string) =>
  apiVersion ? `https://${domain}/api/${apiVersion}/graphql.json` : STOREFRONT_URL
const ADMIN_URL = `https://${domain}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`
const adminUrl = (apiVersion?: string) =>
  apiVersion ? `https://${domain}/admin/api/${apiVersion}/graphql.json` : ADMIN_URL

interface GraphQLResponse<T> {
  data?: T
  errors?: Array<{ message: string; extensions?: Record<string, unknown> }>
}

/** Limite de débit de Shopify atteinte : la demande n'a pas été exécutée, on peut la refaire telle quelle, écriture comprise. */
class DebitDepasse extends Error {}

/** Sur le serveur, les réponses arrivent dans l'ordre des demandes (lib/ordre-rendu) : une page inchangée sort identique. */
function graphqlRequest<T>(...a: Parameters<typeof demander>): Promise<T> {
  const lire = () => demander<T>(...a)
  const { enOrdre } = porteOrdre()
  return enOrdre ? enOrdre(lire) : lire()
}

async function demander<T>(
  url: string,
  headers: Record<string, string>,
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
    body: JSON.stringify(variables ? { query, variables } : { query }),
  })

  let payload: GraphQLResponse<T> | null = null
  try {
    payload = (await res.json()) as GraphQLResponse<T>
  } catch {
    payload = null
  }

  if (!res.ok) {
    throw new Error(`Shopify GraphQL HTTP ${res.status}${payload?.errors ? ': ' + payload.errors.map((e) => e.message).join(' | ') : ''}`)
  }
  if (payload?.errors?.length) {
    const message = `Shopify GraphQL: ${payload.errors.map((e) => e.message).join(' | ')}`
    throw payload.errors.some((e) => e.extensions?.code === 'THROTTLED') ? new DebitDepasse(message) : new Error(message)
  }
  if (!payload || payload.data === undefined) {
    throw new Error('Shopify GraphQL: réponse sans données')
  }
  return payload.data
}

// ─── Storefront API (client-safe, produits/panier/clients) ───
export async function shopifyFetch<T>(
  query: string,
  variables?: Record<string, unknown>,
  options?: { apiVersion?: string }
): Promise<T> {
  try {
    return await graphqlRequest<T>(
      storefrontUrl(options?.apiVersion),
      { 'X-Shopify-Storefront-Access-Token': storefrontAccessToken ?? '' },
      query,
      variables
    )
  } catch (error) {
    console.error('[Shopify] Erreur API:', error)
    throw error
  }
}

// ─── Admin API (server-only, inventory/locations) ────────────
/** Attentes avant de refaire une demande refusée par la limite de débit. */
const ATTENTES_MS = [1000, 2000]

export async function shopifyAdminFetch<T>(
  query: string,
  variables?: Record<string, unknown>,
  options?: { apiVersion?: string }
): Promise<T> {
  if (!adminAccessToken || !domain) {
    throw new Error('[Shopify Admin] SHOPIFY_ADMIN_API_ACCESS_TOKEN non configuré.')
  }
  for (let essai = 0; ; essai++) {
    try {
      return await graphqlRequest<T>(
        adminUrl(options?.apiVersion),
        { 'X-Shopify-Access-Token': adminAccessToken },
        query,
        variables
      )
    } catch (error) {
      if (error instanceof DebitDepasse && essai < ATTENTES_MS.length) {
        await new Promise((r) => setTimeout(r, ATTENTES_MS[essai]))
        continue
      }
      console.error('[Shopify Admin] Erreur API:', error)
      throw error
    }
  }
}
