// Cartes produit en bas d'un guide (demande de Gestion, 23/12/2026) : un lecteur
// convaincu ajoute au panier sans quitter la page. Les produits cités dans le
// guide, en stock d'abord ; un produit retiré du site disparaît. Un guide qui
// n'en cite aucun (pré-workout) montre ce qui est en stock dans son rayon.
import type { BlogArticle } from '@/lib/blog'
import { handlesCites } from '@/lib/blog-produits'
import { getCategoryPage, typesDuRayon } from '@/lib/categories'
import { offresDesCartes } from '@/lib/offres-cartes'
import { availableFirst } from '@/lib/product-order'
import { getProducts } from './index'
import type { ShopifyProduct } from './types'
import { produitsParHandles } from './vedettes'

const MAX = 6

export interface CartesGuide {
  titre: string
  produits: ShopifyProduct[]
}

/** Shopify illisible : liste vide, la page garde ses liens. */
export async function cartesDuGuide(article: BlogArticle): Promise<CartesGuide> {
  const cites = handlesCites(article)
  const titre = 'Les produits dont on parle dans ce guide'
  try {
    if (cites.length) {
      const lus = await produitsParHandles(cites, offresDesCartes())
      return { titre, produits: availableFirst(lus.filter((p): p is ShopifyProduct => p !== null)).slice(0, MAX) }
    }
    const rayon = article.categories.map((c) => getCategoryPage(c.slug)).find((c) => c !== undefined)
    if (!rayon) return { titre, produits: [] }
    const query = typesDuRayon(rayon).map((t) => `product_type:'${t}'`).join(' OR ')
    const { nodes } = await getProducts({ query, first: 50, offres: offresDesCartes() })
    return {
      titre: `En stock au rayon ${rayon.label}`,
      produits: nodes.filter((p) => p.availableForSale !== false && !p.carte?.epuise).slice(0, MAX),
    }
  } catch {
    return { titre, produits: [] }
  }
}
