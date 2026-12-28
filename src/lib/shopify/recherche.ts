// Recherche du site, côté serveur : index du catalogue (Storefront, donc
// seulement les fiches publiées sur le site : la réserve n'y est jamais) mis
// en cache, puis moteur pur de lib/recherche.

import { cacheOrdonne } from '@/lib/ordre-rendu'
import { rechercherCorrige, rechercherProches, type Trouvaille, type VarianteRecherchable } from '@/lib/recherche'
import { computeCardPrice, type PrixVariante } from '@/lib/product-price'
import { shopifyFetch } from './client'
import { withCardPrice } from './index'
import { aDesVariantes, variantesVisibles } from '@/lib/variantes-masquees'
import { INDEX_RECHERCHE } from './queries/products'
import type { ShopifyProduct } from './types'

type VarianteIndex = VarianteRecherchable & PrixVariante
type FicheIndex = ShopifyProduct & { variantes: VarianteIndex[] }
type FicheBrute = ShopifyProduct & { variantes?: { nodes: VarianteIndex[] } }

type Page = {
  products: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: FicheBrute[] }
}

/** Tout le catalogue publié, meilleures ventes d'abord (pages de 250, 4 au plus). */
async function chargerIndex(): Promise<FicheIndex[]> {
  const out: FicheIndex[] = []
  let after: string | null = null
  for (let page = 0; page < 4; page++) {
    const data: Page = await shopifyFetch(INDEX_RECHERCHE, { first: 250, after })
    for (const p of data.products.nodes.filter(aDesVariantes)) {
      out.push({ ...withCardPrice(p), variantes: variantesVisibles(p.variantes?.nodes ?? []) })
    }
    if (!data.products.pageInfo.hasNextPage) break
    after = data.products.pageInfo.endCursor
  }
  return out
}

/** Index partagé par /api/search et /search, renouvelé toutes les 10 minutes. */
const indexEnCache = cacheOrdonne(chargerIndex, ['recherche-index-v3'], { revalidate: 600 })

/**
 * Tout le catalogue publié sur le site, meilleures ventes d'abord, avec le
 * début de la description (même cache de 10 minutes que la recherche). Pour
 * les liens calculés côté serveur (lib/composer-pre-workout).
 */
export async function catalogueDuSite(): Promise<ShopifyProduct[]> {
  return indexEnCache()
}

/** Fiche trouvée, et la variante demandée (« whey vanille » → Vanille / 1 kg). */
export interface ResultatRecherche {
  produit: ShopifyProduct
  /** Numéro de la variante pour ?variant= (pas le gid), null sans parfum demandé. */
  varianteId: string | null
  varianteTitre: string | null
}

/** Les `limite` premières fiches, leur nombre total, et la recherche corrigée d'une faute (null : aucune). */
export async function rechercherProduits(
  q: string,
  limite: number
): Promise<{ resultats: ResultatRecherche[]; total: number; corrigee: string | null }> {
  const { trouvailles, corrigee } = rechercherCorrige(await indexEnCache(), q)
  return { resultats: trouvailles.slice(0, limite).map(pourLaCarte), total: trouvailles.length, corrigee }
}

/** Quand rien ne répond à toute la recherche : les fiches les plus proches, et les mots gardés. */
export async function rechercherProduitsProches(
  q: string,
  limite: number
): Promise<{ mots: string; resultats: ResultatRecherche[] } | null> {
  const p = rechercherProches(await indexEnCache(), q)
  return p && { mots: p.mots, resultats: p.trouvailles.slice(0, limite).map(pourLaCarte) }
}

function pourLaCarte({ produit, variante }: Trouvaille<FicheIndex>): ResultatRecherche {
  // Ni la description ni la liste des variantes ne partent au navigateur.
  const { variantes: _v, description: _d, ...fiche } = produit
  return {
    // Variante trouvée : SON prix (« Vanille / 1 kg » n'affiche pas le
    // « dès » du 500 g), avec sa remise si elle en a une.
    produit: variante ? { ...fiche, cardPrice: computeCardPrice([variante]) } : fiche,
    varianteId: variante ? variante.id.split('/').pop() ?? null : null,
    varianteTitre: variante?.title ?? null,
  }
}
