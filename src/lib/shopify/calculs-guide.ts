// Fiches lues pour les guides qui parlent du stock (lib/calculs-guide), et leurs cartes.
import { calculer, PACK_CREATINES, SANS_CALCUL, type Calculs, type FicheGuide, type SujetCalcul } from '@/lib/calculs-guide'
import { offresDesCartes } from '@/lib/offres-cartes'
import { CHAMP_MASQUE, variantesVisibles } from '@/lib/variantes-masquees'
import { shopifyFetch } from './client'
import type { ShopifyProduct } from './types'
import { produitsParHandles } from './vedettes'

const meta = (cle: string, champ: string) => `${cle}: metafield(namespace: "custom", key: "${champ}") { value }`
const REQUETE = `
  query FichesGuide($query: String!) {
    products(first: 60, query: $query, sortKey: BEST_SELLING) {
      nodes {
        handle title vendor productType tags description
        ${meta('composition', 'composition')} ${meta('valeurs', 'valeurs_nutritionnelles')} ${meta('format', 'format')}
        variants(first: 60) { nodes { availableForSale quantityAvailable price { amount } selectedOptions { name value } ${CHAMP_MASQUE} } }
      }
    }
  }
`
/** Le pack de créatines n'a pas le type « Créatine » : son étiquette « creatine » le ramène. */
const RECHERCHE: Record<SujetCalcul, string> = {
  creatine: "product_type:'Créatine' OR tag:creatine",
  citrulline: 'tag:citrulline',
  musclewhey: 'tag:whey',
}

type Meta = { value: string } | null
interface Lue {
  handle: string
  title: string
  vendor: string
  productType: string
  tags: string[]
  description: string
  composition: Meta
  valeurs: Meta
  format: Meta
  variants: {
    nodes: { availableForSale: boolean; quantityAvailable: number | null; price: { amount: string }; selectedOptions: { name: string; value: string }[]; masque?: Meta }[]
  }
}

const estPack = (p: { handle: string; tags: string[] }) => p.tags.some((t) => t.toLowerCase() === 'pack')

/** Vendable, et pas à zéro en précommande. Un pack n'a pas de stock à lui : Shopify le dit vendable ou non. */
const fiche = (p: Lue): FicheGuide => ({
  handle: p.handle,
  title: p.title,
  vendor: p.vendor,
  productType: p.productType,
  tags: p.tags,
  description: p.description,
  composition: p.composition?.value,
  valeurs: p.valeurs?.value,
  format: p.format?.value,
  variantes: variantesVisibles(p.variants.nodes).map((v) => ({
    prix: parseFloat(v.price.amount),
    enStock: v.availableForSale && (estPack(p) || v.quantityAvailable === null || v.quantityAvailable > 0),
    options: v.selectedOptions,
  })),
})

export interface CalculsLus {
  calculs: Calculs
  cartes: ShopifyProduct[]
}

/** Shopify illisible : aucun calcul, le guide garde ses textes. */
export async function lireCalculs(sujet: SujetCalcul): Promise<CalculsLus> {
  try {
    const { products } = await shopifyFetch<{ products: { nodes: Lue[] } }>(REQUETE, { query: RECHERCHE[sujet] })
    const calculs = calculer(sujet, products.nodes.filter((p) => !estPack(p) || p.handle === PACK_CREATINES.handle).map(fiche))
    const lues = await produitsParHandles(calculs.handles, offresDesCartes())
    return { calculs, cartes: lues.filter((p): p is ShopifyProduct => p !== null && p.availableForSale !== false) }
  } catch {
    return { calculs: SANS_CALCUL, cartes: [] }
  }
}
