// Client GraphQL Shopify minimal, basé sur `fetch`.
//
// PERF (2026-09-05) : `graphql-request` embarquait le paquet `graphql`
// (analyseur, schéma, polyfills core-js) dans le bundle client — ~17 Ko gzip
// chargés sur TOUTES les pages via CartContext → lib/shopify. Une requête
// Storefront, c'est un POST JSON { query, variables } : pas besoin de plus.
// Même contrat qu'avant : renvoie `data`, lève une Error si HTTP non-OK ou si
// la réponse contient `errors` (comportement de graphql-request conservé).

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

// Pendant la construction du site (next build), une seule réponse en échec
// annule la mise en ligne (22/12/2026) : on redemande après 1 s, puis 3 s.
// Jamais en ligne : un visiteur n'attend pas, et une écriture n'est pas répétée.
const ATTENTES_BUILD = [1000, 3000]

async function graphqlRequest<T>(
  url: string,
  headers: Record<string, string>,
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const attentes = process.env.NEXT_PHASE === 'phase-production-build' ? ATTENTES_BUILD : []
  for (const attente of attentes) {
    try {
      return await envoyer<T>(url, headers, query, variables)
    } catch (error) {
      console.warn(`[Shopify] Échec pendant la construction, nouvel essai : ${error instanceof Error ? error.message : error}`)
      await new Promise((r) => setTimeout(r, attente))
    }
  }
  return envoyer<T>(url, headers, query, variables)
}

async function envoyer<T>(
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
    throw new Error(`Shopify GraphQL: ${payload.errors.map((e) => e.message).join(' | ')}`)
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
export async function shopifyAdminFetch<T>(
  query: string,
  variables?: Record<string, unknown>,
  options?: { apiVersion?: string }
): Promise<T> {
  if (!adminAccessToken || !domain) {
    throw new Error('[Shopify Admin] SHOPIFY_ADMIN_API_ACCESS_TOKEN non configuré.')
  }
  try {
    return await graphqlRequest<T>(
      adminUrl(options?.apiVersion),
      { 'X-Shopify-Access-Token': adminAccessToken },
      query,
      variables
    )
  } catch (error) {
    console.error('[Shopify Admin] Erreur API:', error)
    throw error
  }
}
