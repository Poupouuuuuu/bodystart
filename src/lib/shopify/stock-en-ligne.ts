// Quantité vendable en ligne d'une variante (`sellableOnlineQuantity`, API
// Admin) : emplacements des ventes en ligne seulement, dépôts exclus, composants
// d'un pack compris (cf. stock-boutique.ts). Serveur uniquement.
import { shopifyAdminFetch } from './client'

const LOT = 100

export async function stocksEnLigne(ids: string[]): Promise<Record<string, number>> {
  const uniques = [...new Set(ids)]
  const out: Record<string, number> = {}
  for (let i = 0; i < uniques.length; i += LOT) {
    const { nodes } = await shopifyAdminFetch<{ nodes: ({ id?: string; sellableOnlineQuantity?: number | null } | null)[] }>(
      'query StocksEnLigne($ids: [ID!]!) { nodes(ids: $ids) { ... on ProductVariant { id sellableOnlineQuantity } } }',
      { ids: uniques.slice(i, i + LOT) }
    )
    for (const n of nodes) if (n?.id && typeof n.sellableOnlineQuantity === 'number') out[n.id] = n.sellableOnlineQuantity
  }
  return out
}
