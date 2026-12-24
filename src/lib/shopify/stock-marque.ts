// Stock vendable des produits d'une marque, pour ranger sa page (Gestion, 24/12/2026).
// Lu à part : les cartes n'ont pas ce chiffre, et le navigateur n'en a pas besoin.
import { shopifyFetch } from './client'

const REQUETE = `
  query StockMarque($query: String!) {
    products(first: 100, query: $query) {
      nodes { handle variants(first: 100) { nodes { quantityAvailable } } }
    }
  }
`

interface Reponse {
  products: { nodes: { handle: string; variants: { nodes: { quantityAvailable: number | null }[] } }[] }
}

/** { handle: unités vendables, toutes variantes }. Shopify illisible : vide, la page garde l'ordre des ventes. */
export async function stocksDeMarque(vendor: string): Promise<Record<string, number>> {
  try {
    const { products } = await shopifyFetch<Reponse>(REQUETE, { query: `vendor:'${vendor}'` })
    return Object.fromEntries(products.nodes.map((p) => [p.handle, p.variants.nodes.reduce((n, v) => n + Math.max(0, v.quantityAvailable ?? 0), 0)]))
  } catch {
    return {}
  }
}
