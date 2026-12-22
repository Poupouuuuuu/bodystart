// Règles d'affichage du bandeau newsletter (08/10/2026). Pur, testé.
// - à partir de la 2ᵉ page vue, après un court délai ; sur la 1re, au bout de
//   45 s seulement (relecture du 22/12/2026 : l'intention de sortie l'ouvrait
//   en moins de 6 s, elle est retirée) ;
// - jamais sur /conseil, /jeu, les fiches produit, la caisse ni un checkout, ni
//   quand le panier est ouvert ;
// - une fois par visiteur tous les 30 jours.

export const NEWSLETTER_FLAG = 'bs_newsletter_popup'
export const PAGE_VIEWS_KEY = 'bs_pages_vues'
export const NEWSLETTER_COOLDOWN_MS = 30 * 24 * 3600 * 1000

const EXCLUDED_PREFIXES = ['/staff', '/checkout', '/jeu', '/conseil']

export function isExcludedPath(pathname: string | null | undefined): boolean {
  if (!pathname) return true
  if (EXCLUDED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return true
  // Fiche produit (/products/<handle>), pas le catalogue /products
  return /^\/products\/[^/]+/.test(pathname)
}

/**
 * Valeur du drapeau → déjà vu il y a moins de 30 jours ? L'ancien drapeau
 * « 1 » (sans date, avant le 08/10/2026) compte comme vu récemment : le
 * composant le remplace par la date du jour pour ne pas réafficher le bandeau
 * à tous les anciens visiteurs d'un coup.
 */
export function seenRecently(raw: string | null, now: number): boolean {
  if (!raw) return false
  if (raw === '1') return true
  const at = Number(raw)
  return Number.isFinite(at) && now - at < NEWSLETTER_COOLDOWN_MS
}

/** Délai avant l'ouverture : 8 s à partir de la 2ᵉ page vue de la visite, 45 s sur la 1re. */
export function delaiOuverture(pageViews: number): number {
  return pageViews >= 2 ? 8_000 : 45_000
}
