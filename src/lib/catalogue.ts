// Catalogue « Tous les produits » découpé en pages (SEO 2, maillage).
//
// /products affiche 12 cartes dans le HTML puis « Voir plus » en JavaScript :
// sans JS (et pour un robot qui ne clique pas), 12 produits sur 114 avaient
// un lien. Les pages /products/page/2, /3… reprennent la même liste, dans le
// même ordre que la vue par défaut du catalogue, 12 par page, rendues côté
// serveur avec leur propre canonical.
//
// Chemin plutôt que ?page=2 : lire la requête rendrait /products dynamique
// (plus de cache CDN, Shopify appelé à chaque visite). /products/page/N reste
// en ISR comme /products.
//
// Pur, sans réseau. Testé dans catalogue.test.ts.

import { familyOf, type Family } from '@/lib/merchandising'

export const PAR_PAGE = 12

/** Un pack (variante à composants vendue à part, page /packs), pas un produit tagué « pack ». */
export function estPackCatalogue(p: { productType?: string | null }): boolean {
  return (p.productType ?? '').trim().toLowerCase() === 'pack'
}

/**
 * Vedettes de Gestion en tête (metafield bodystart.accueil_vedettes, dans son
 * ordre), en stock seulement, puis tout le reste dans l'ordre reçu, sans
 * doublon. Sert aux onglets de l'accueil (lib/accueil-rayons). Du 28/11 au
 * 22/12/2026, elles ouvraient aussi /products ; depuis, voir ordreRecommande.
 */
export function vedettesDabord<T extends { handle: string; availableForSale?: boolean; carte?: { epuise?: true } | null }>(
  produits: T[],
  handles: readonly string[]
): T[] {
  const parHandle = new Map(produits.map((p) => [p.handle, p]))
  const tete: T[] = []
  const pris = new Set<string>()
  for (const h of handles) {
    const p = parHandle.get(h)
    if (!p || pris.has(h) || p.availableForSale === false || p.carte?.epuise) continue
    tete.push(p)
    pris.add(h)
  }
  return [...tete, ...produits.filter((p) => !pris.has(p.handle))]
}

/** Jamais dans les 12 premiers « Recommandés » ; la carte cadeau non plus. */
const HORS_PREMIERS: Family[] = ['shaker', 'accessoire']
/** Un seul de chaque dans les 12 premiers, en 11e et 12e : petits prix du comptoir. */
const UN_SEUL: Family[] = ['collation', 'boisson']

/**
 * Ordre « Recommandés » : la vue par défaut de /products et de ses pages
 * (Gestion, 22/12/2026). L'ordre des ventes de Shopify, sauf dans les 12
 * premiers : une barre et une boisson au plus, en 11e et 12e, ni accessoire ni
 * carte cadeau. Les ventes comptent en unités : sans cette règle, des articles
 * offerts (shaker) et des canettes ouvraient la page. Les autres suivent, dans
 * l'ordre des ventes ; les épuisés ferment la liste. « Les plus vendus », le
 * deuxième tri, est l'ordre des ventes sans retouche.
 */
export function ordreRecommande<
  T extends {
    availableForSale?: boolean
    productType?: string | null
    tags?: string[] | null
    isGiftCard?: boolean | null
    carte?: { epuise?: true } | null
  },
>(ventes: T[]): T[] {
  const epuise = (p: T) => p.availableForSale === false || !!p.carte?.epuise
  const enStock = ventes.filter((p) => !epuise(p))
  const famille = new Map(enStock.map((p) => [p, familyOf(p)]))
  const petits = UN_SEUL.flatMap((f) => enStock.find((p) => famille.get(p) === f) ?? [])
  const pots = enStock.filter((p) => !p.isGiftCard && ![...HORS_PREMIERS, ...UN_SEUL].includes(famille.get(p)!))
  const premiers = [...pots.slice(0, PAR_PAGE - petits.length), ...petits]
  return [...premiers, ...enStock.filter((p) => !premiers.includes(p)), ...ventes.filter(epuise)]
}

export function nombreDePages(total: number): number {
  return Math.max(1, Math.ceil(total / PAR_PAGE))
}

/** Produits de la page `n` (1 = /products), ou null si la page n'existe pas. */
export function pageCatalogue<T>(produits: T[], n: number): T[] | null {
  if (!Number.isInteger(n) || n < 1 || n > nombreDePages(produits.length)) return null
  return produits.slice((n - 1) * PAR_PAGE, n * PAR_PAGE)
}

export function lienPage(n: number): string {
  return n <= 1 ? '/products' : `/products/page/${n}`
}

/** « 2 » → 2 ; « 02 », « 1 », « 2.5 », « abc » → null (une seule URL par page). */
export function numeroDePage(brut: string): number | null {
  if (!/^[1-9]\d*$/.test(brut)) return null
  const n = Number(brut)
  return n >= 2 ? n : null
}
