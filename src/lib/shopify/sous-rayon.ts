// Produits d'une page de famille (lib/sous-rayons), côté serveur : la grille du
// rayon Protéines, triée par ventes, et les fiches du tableau comparatif.

import { cache } from 'react'
import { lignesComparatif, type FicheComparable, type LigneComparatif } from '@/lib/comparatif'
import { offresDesCartes } from '@/lib/offres-cartes'
import { availableFirst } from '@/lib/product-order'
import type { SousRayon } from '@/lib/sous-rayons'
import { dansSousCategorie, PRIORITES, SOUS_CATEGORIES } from '@/lib/sous-categories'
import { shopifyFetch } from './client'
import { getProducts } from './index'
import { FICHES_COMPARABLES } from './queries/products'
import type { ShopifyProduct } from './types'

const TYPE = "product_type:'Protéines'"
const PROCHES = 4

export interface ContenuSousRayon {
  /** Les produits de la famille, en stock d'abord. */
  produits: ShopifyProduct[]
  enStock: number
  lignes: LigneComparatif[]
  /** Rien en stock : d'autres protéines disponibles, les plus vendues d'abord. */
  proches: ShopifyProduct[]
}

/** `cache` : une lecture par rendu, partagée entre la page et sa description. */
export const contenuSousRayon = cache(async (sr: SousRayon): Promise<ContenuSousRayon> => {
  const [rayon, fiches] = await Promise.all([
    getProducts({ query: TYPE, first: 100, offres: offresDesCartes() }).then((r) => r.nodes, () => []),
    shopifyFetch<{ products: { nodes: FicheComparable[] } }>(FICHES_COMPARABLES, { query: TYPE }).then(
      (r) => r.products.nodes,
      () => []
    ),
  ])
  const enVente = (p: ShopifyProduct) => p.availableForSale !== false && !p.carte?.epuise
  const deLaFamille = (p: ShopifyProduct) => dansSousCategorie(p.tags, sr.famille, SOUS_CATEGORIES.proteines, PRIORITES.proteines)
  const produits = availableFirst(rayon.filter(deLaFamille))
  const handles = new Set(produits.map((p) => p.handle))
  const enStock = produits.filter(enVente).length
  return {
    produits,
    enStock,
    lignes: lignesComparatif(fiches.filter((f) => handles.has(f.handle)), sr),
    proches: enStock ? [] : rayon.filter((p) => !deLaFamille(p) && enVente(p)).slice(0, PROCHES),
  }
})
