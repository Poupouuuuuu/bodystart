import { LIVRAISON_OFFERTE } from '@/lib/shipping'
/**
 * Alerte « me prévenir quand c'est de retour » — logique pure (testable).
 *
 * - Validation des entrées du formulaire (email, id de variante).
 * - Lecture du payload du webhook Shopify `inventory_levels/update`.
 * - Construction de l'email « De retour en stock » (Resend), dans le ton du
 *   site (tutoiement, palette V2).
 */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const VARIANT_GID_RE = /^gid:\/\/shopify\/ProductVariant\/\d+$/

export function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && EMAIL_RE.test(value)
}

export function isValidVariantGid(value: unknown): value is string {
  return typeof value === 'string' && VARIANT_GID_RE.test(value)
}

/** « gid://shopify/InventoryItem/123 » → « 123 » (clé du payload webhook). */
export function gidToNumericId(gid: string): string {
  const m = /\/(\d+)$/.exec(gid)
  if (!m) throw new Error(`gid invalide : ${gid}`)
  return m[1]
}

export interface InventoryLevelPayload {
  inventoryItemId: string
  available: number | null
  locationId: string | null
}

/**
 * Payload Shopify `inventory_levels/update` :
 *   { inventory_item_id: 123, location_id: 456, available: 3, updated_at: … }
 * Retourne null si le payload n'a pas la forme attendue.
 */
export function parseInventoryLevelPayload(payload: unknown): InventoryLevelPayload | null {
  if (!payload || typeof payload !== 'object') return null
  const p = payload as Record<string, unknown>
  const rawId = p.inventory_item_id
  if (typeof rawId !== 'number' && typeof rawId !== 'string') return null
  const inventoryItemId = String(rawId)
  if (!/^\d+$/.test(inventoryItemId)) return null
  const available =
    typeof p.available === 'number' ? p.available : p.available === null ? null : Number.NaN
  if (Number.isNaN(available)) return null
  const locationId =
    typeof p.location_id === 'number' || typeof p.location_id === 'string' ? String(p.location_id) : null
  return { inventoryItemId, available, locationId }
}

// ─── Cron de rattrapage (/api/stock-alert/sweep) ─────────────────────────────

/** Découpe un tableau en lots de `size` (Shopify `nodes(ids:)` accepte 250 ids, on reste prudent). */
export function chunk<T>(items: T[], size: number): T[][] {
  if (size <= 0) throw new Error('chunk: taille invalide')
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/**
 * Vercel appelle un cron avec « Authorization: Bearer <CRON_SECRET> ».
 * Sans secret configuré, on refuse tout (fail closed). Comparaison à temps constant.
 */
export function isAuthorizedCron(authHeader: string | null | undefined, secret: string | undefined): boolean {
  if (!secret || secret.length < 16) return false
  if (typeof authHeader !== 'string') return false
  const expected = `Bearer ${secret}`
  if (authHeader.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= authHeader.charCodeAt(i) ^ expected.charCodeAt(i)
  return diff === 0
}

/**
 * Ids des variantes de nouveau achetables en ligne. `dispo` vient de l'API
 * Storefront (lib/shopify/disponibilite) : produit publié sur le site et
 * stock dans un emplacement des ventes en ligne. Variante absente = non.
 */
export function selectBackInStockVariantIds(ids: string[], dispo: Readonly<Record<string, boolean>>): string[] {
  return [...new Set(ids)].filter((id) => VARIANT_GID_RE.test(id) && dispo[id] === true)
}

/**
 * Le webhook `inventory_levels/update` part pour chaque emplacement. Seul un
 * emplacement des ventes en ligne (une boutique, jamais un dépôt) peut
 * déclencher « De retour en stock ». `emplacements` : gids des boutiques.
 */
export function estEmplacementEnLigne(locationId: string | null, emplacements: ReadonlySet<string>): boolean {
  return locationId !== null && /^\d+$/.test(locationId) && emplacements.has(`gid://shopify/Location/${locationId}`)
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface BackInStockEmailInput {
  productTitle: string
  variantTitle: string | null
  productHandle: string
  /** gid de la variante attendue : la fiche s'ouvre sur son parfum, son format et son prix. */
  variantId?: string | null
  /** Stock vendable en ligne à l'envoi ; null s'il n'a pas pu être lu. */
  stock?: number | null
  siteUrl: string
}

/** « Il n'y en a pas beaucoup » : seulement quand c'est vrai (Digital, 23/12/2026). */
export const STOCK_RARE = 5

export interface BackInStockEmail {
  subject: string
  html: string
  text: string
}

/** Variante « Default Title » = produit sans option → on ne l'affiche pas. */
export function displayVariantTitle(variantTitle: string | null | undefined): string | null {
  if (!variantTitle) return null
  const t = variantTitle.trim()
  if (!t || t.toLowerCase() === 'default title') return null
  return t
}

export function buildBackInStockEmail(input: BackInStockEmailInput): BackInStockEmail {
  const variant = displayVariantTitle(input.variantTitle)
  const name = variant ? `${input.productTitle} (${variant})` : input.productTitle
  const url = `${input.siteUrl.replace(/\/$/, '')}/products/${input.productHandle}${isValidVariantGid(input.variantId) ? `?variant=${gidToNumericId(input.variantId)}` : ''}`
  const rare = typeof input.stock === 'number' && input.stock > 0 && input.stock <= STOCK_RARE
  const safeName = escapeHtml(name)
  const subject = `De retour en stock : ${name}`

  const text = [
    `Bonne nouvelle : ${name} est de retour sur bodystart-nutrition.fr.`,
    rare ? `Il n'y en a pas beaucoup, alors ne traîne pas : ${url}` : `Le voir : ${url}`,
    '',
    `Retrait gratuit en boutique à Coignières, ou livraison partout en France (${LIVRAISON_OFFERTE}).`,
    '',
    "Tu reçois cet email parce que tu as demandé à être prévenu du retour de ce produit. C'est une alerte unique, pas une newsletter.",
    'BodyStart Nutrition · 8 rue du Pont des Landes, 78310 Coignières · 07 61 84 75 80',
  ].join('\n')

  const html = `
<div style="margin:0;padding:0;background:#F4F2EE;font-family:Archivo,Arial,Helvetica,sans-serif;color:#171614;">
  <div style="max-width:560px;margin:0 auto;padding:32px 20px;">
    <p style="margin:0 0 24px;font-size:18px;font-weight:800;letter-spacing:.5px;color:#171614;">BODYSTART</p>
    <div style="background:#FFFFFF;border-radius:16px;padding:28px 24px;">
      <h1 style="margin:0 0 16px;font-size:28px;line-height:1.1;font-weight:800;color:#171614;">C&#39;est de retour&nbsp;!</h1>
      <p style="margin:0 0 12px;font-size:16px;line-height:1.6;">Bonne nouvelle&nbsp;: <strong>${safeName}</strong> est de nouveau disponible sur bodystart-nutrition.fr.</p>
${rare ? '      <p style="margin:0 0 12px;font-size:16px;line-height:1.6;">Il n&#39;y en a pas beaucoup, alors ne traîne pas.</p>\n' : ''}      <p style="margin:24px 0 28px;">
        <a href="${url}" style="display:inline-block;background:#1F4D14;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:16px;padding:16px 28px;border-radius:12px;">Voir le produit</a>
      </p>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#66635D;">Retrait gratuit en boutique à Coignières, ou livraison partout en France (${LIVRAISON_OFFERTE.replace(/\u00a0/g, '&nbsp;')}).</p>
    </div>
    <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#66635D;">
      Tu reçois cet email parce que tu as demandé à être prévenu du retour de ce produit. C&#39;est une alerte unique, pas une newsletter.<br>
      BodyStart Nutrition · 8 rue du Pont des Landes, 78310 Coignières · 07 61 84 75 80
    </p>
  </div>
</div>`.trim()

  return { subject, html, text }
}
