/**
 * Produit arrêté : étiquette Shopify « arrete », posée par la boutique sur le
 * produit entier (Gestion, 24/12/2026). Tant qu'il reste du stock, rien ne change.
 * Tout à zéro : la fiche dit qu'il ne sera pas réapprovisionné, sans « Me prévenir ».
 */
export function estArrete(tags: readonly string[] | null | undefined): boolean {
  return (tags ?? []).some((t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase() === 'arrete')
}
