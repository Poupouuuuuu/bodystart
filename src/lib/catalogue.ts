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
import { availableFirst } from '@/lib/product-order'

export const PAR_PAGE = 12

/** Un pack (variante à composants vendue à part, page /packs), pas un produit tagué « pack ». */
export function estPackCatalogue(p: { productType?: string | null }): boolean {
  return (p.productType ?? '').trim().toLowerCase() === 'pack'
}

/**
 * Vedettes de Gestion en tête (metafield bodystart.accueil_vedettes, dans son
 * ordre), en stock seulement, puis tout le reste dans l'ordre reçu, sans
 * doublon. Sert aux onglets de l'accueil (lib/accueil-rayons). Du 28/11 au
 * 22/12/2026, elles ouvraient aussi /products ; depuis, voir ordreCatalogue.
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

/** Petits prix pris au comptoir. */
const EN_FIN: Family[] = ['collation', 'boisson', 'shaker', 'accessoire']

/**
 * Ordre de la vue par défaut de /products, annoncé « Les plus vendus » : le
 * classement des ventes de Shopify, caisse comprise (Gestion, 22/12/2026 : « les
 * vraies ventes »). Dans la première page seulement, barres, boissons,
 * accessoires et carte cadeau passent après les pots, comme sur l'accueil : les 12 premiers
 * restent les 12 plus vendus, sans canette en ouverture. Épuisés en fin de liste.
 */
export function ordreCatalogue<
  T extends { availableForSale?: boolean; productType?: string | null; tags?: string[] | null; isGiftCard?: boolean | null },
>(produits: T[]): T[] {
  const ordre = availableFirst(produits)
  const tete = ordre.slice(0, PAR_PAGE).filter((p) => p.availableForSale !== false)
  const enFin = (p: T) => p.isGiftCard === true || EN_FIN.includes(familyOf(p))
  return [...tete.filter((p) => !enFin(p)), ...tete.filter(enFin), ...ordre.slice(tete.length)]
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
