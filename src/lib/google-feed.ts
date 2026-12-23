/**
 * Flux produit Google Merchant — logique pure (testable sans réseau).
 *
 * RSS 2.0 + namespace g: (http://base.google.com/ns/1.0), un <item> par
 * VARIANTE achetable. Source : Admin API (le barcode/GTIN n'existe pas en
 * Storefront), disponibilité lue par l'API Storefront (lib/shopify/disponibilite :
 * l'Admin additionne les dépôts). Règles anti-suspension :
 *   - aucun item sans prix, sans image ou sans lien ;
 *   - prix = prix Shopify (le même que la fiche produit → concordance) ;
 *   - seul critère de présence : publié sur BodyStart Site (lu par l'API
 *     Storefront, comme le plan du site), moins l'étiquette `exclu-google`. Le
 *     canal Online Store ne compte plus : six produits en vente en étaient
 *     absents (23/12/2026).
 *   - jamais un produit de la réserve (vendu au comptoir, avec conseil) : le
 *     métachamp seo.hidden le marque, quel que soit son canal.
 *   - jamais une marque de MARQUES_HORS_GOOGLE, qui reste en vente sur le site.
 *   - coffrets de Noël : seulement pendant leur période (lib/coffrets).
 *
 * Deux flux, une seule liste : google-feed.xml (tous les articles) et
 * google-stock-boutique.xml (ceux en stock à Coignières, pour les fiches
 * locales gratuites). Mêmes g:id.
 */

import { titreGoogle, type OptionVariante } from './titre-google'
import { coffretsVisibles, estCoffret } from './coffrets'
import { variantesVisibles } from './variantes-masquees'

// ─── Types (sous-ensemble Admin API utilisé) ───

export interface FeedVariant {
  id: string // gid://shopify/ProductVariant/123
  title: string // "Vanille / 810g" ou "Default Title"
  sku: string | null
  barcode: string | null
  price: string // "29.9"
  compareAtPrice: string | null
  /** Achetable en ligne (API Storefront, emplacements des ventes en ligne seulement). */
  availableForSale: boolean
  /** Lot à composants (pack, coffret) : g:is_bundle yes. */
  requiresComponents?: boolean
  /** Metafield bodystart.masquer_site : masquée si true et non achetable (lib/variantes-masquees). */
  masque?: { value: string } | null
  image: { url: string } | null
  selectedOptions?: OptionVariante[]
  /** Vendable aux emplacements des ventes en ligne : aujourd'hui Coignières seule (lib/shopify/stock-boutique). */
  sellableOnlineQuantity?: number | null
}

export interface FeedProduct {
  id: string // gid://shopify/Product/123
  title: string
  handle: string
  descriptionHtml: string | null
  vendor: string | null
  productType: string | null
  tags: string[]
  /** Métachamp custom.format. */
  format?: { value: string } | null
  /** Métachamp seo.hidden : « 1 » sur tout produit de la réserve. */
  reserve?: { value: string } | null
  /**
   * Publié sur le canal du site (au moins une variante lue par l'API
   * Storefront). Sinon : fiche retirée, ou produit du comptoir seul. Son URL
   * redirige ou répond 404, Merchant la refuserait.
   */
  publieSurLeSite: boolean
  featuredImage: { url: string } | null
  images: { nodes: { url: string }[] }
  variants: { nodes: FeedVariant[] }
}

export const EXCLUDE_TAG = 'exclu-google'

/** Marques vendues sur le site mais pas montrées dans Google (décision de Gestion, 23/12/2026). Nom exact du fournisseur Shopify. */
export const MARQUES_HORS_GOOGLE = ['OstroVit']

// IDs relevés dans la taxonomie OFFICIELLE Google le 2026-08-05
// (google.com/basepages/producttype/taxonomy-with-ids.en-US.txt) :
//   525  = Health & Beauty > Health Care > Fitness & Nutrition > Vitamins & Supplements
//   2984 = Health & Beauty > Health Care > Fitness & Nutrition > Nutrition Bars
//   5723 = Food, Beverages & Tobacco > Beverages > Sports & Energy Drinks
// ⚠️ BUG HISTORIQUE corrigé : le feed envoyait 2984 pour TOUT le catalogue en
// le croyant « Vitamins & Supplements » — 2984 est en réalité « Nutrition
// Bars » : tous les produits étaient déclarés à Google comme des barres.
// Accessoires (shaker, entonnoir, serviette…) : AUCUNE catégorie émise — trop
// hétérogènes pour un mapping par productType, l'auto-classification Google
// fait mieux qu'une catégorie fausse.
export function googleCategoryFor(productType: string | null): string | null {
  switch (productType) {
    case 'Barres protéinées':
    case 'Snacks':
      return '2984' // Nutrition Bars (barres, cookies et snacks protéinés)
    case 'Boissons':
      return '5723' // Sports & Energy Drinks
    case 'Accessoires':
      return null
    default:
      return '525' // Vitamins & Supplements (protéines, créatine, santé…)
  }
}

// ─── Échappement XML ───

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** CDATA sûre : une séquence `]]>` dans le texte casserait la section. */
export function cdata(s: string): string {
  return `<![CDATA[${s.replace(/\]\]>/g, ']]]]><![CDATA[>')}]]>`
}

/** descriptionHtml → texte brut (tags retirés, entités décodées, espaces normalisés). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6])[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&eacute;/gi, 'é')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()
}

/**
 * GTIN valide = 8/12/13/14 chiffres avec clé GS1 correcte (EAN-13, UPC-A…).
 * Tout le reste (codes internes, vides, "N/A") → pas de g:gtin émis.
 */
export function isValidGtin(barcode: string | null | undefined): barcode is string {
  if (!barcode) return false
  const digits = barcode.trim()
  if (!/^\d{8}$|^\d{12}$|^\d{13}$|^\d{14}$/.test(digits)) return false
  // Clé GS1 : somme pondérée 1/3 depuis la droite (hors clé), mod 10
  const nums = digits.split('').map(Number)
  const check = nums.pop()!
  const sum = nums.reverse().reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 === check
}

/** "29.9" → "29.90 EUR" (TTC, point décimal — format Google). */
export function formatGooglePrice(amount: string): string | null {
  const n = parseFloat(amount)
  if (!Number.isFinite(n) || n <= 0) return null
  return `${n.toFixed(2)} EUR`
}

export function numericId(gid: string): string {
  return gid.split('/').pop() ?? gid
}

// ─── Construction du flux ───

/** Code du magasin, écrit exactement comme dans la fiche Google (sensible à la casse). */
export const CODE_MAGASIN = 'COIGNIERES'

export interface FeedItemCounters {
  items: number
  skippedNoImage: number
  skippedHidden: number // variantes masquées sur le site (lib/variantes-masquees)
  skippedNoPrice: number
  skippedProducts: number // non publié sur le site, réserve, marque ou étiquette exclue, coffret hors période
}

export function buildGoogleFeedXml(
  products: FeedProduct[],
  siteUrl: string,
  maintenant = new Date()
): { xml: string; stock: string; counters: FeedItemCounters } {
  const base = siteUrl.replace(/\/+$/, '')
  const counters: FeedItemCounters = { items: 0, skippedNoImage: 0, skippedHidden: 0, skippedNoPrice: 0, skippedProducts: 0 }
  const items: string[] = []
  const enBoutique: string[] = []

  for (const p of products) {
    const exclu =
      !p.publieSurLeSite ||
      Number(p.reserve?.value) > 0 ||
      p.tags.includes(EXCLUDE_TAG) ||
      MARQUES_HORS_GOOGLE.includes(p.vendor?.trim() ?? '') ||
      (estCoffret(p) && !coffretsVisibles(maintenant))
    if (!p.handle || exclu) {
      counters.skippedProducts++
      continue
    }

    const fiche = `${base}/products/${encodeURIComponent(p.handle)}`
    const brand = p.vendor?.trim() || 'BodyStart'
    const description = (htmlToText(p.descriptionHtml ?? '') || p.title).slice(0, 5000)
    const groupId = numericId(p.id)
    const productImages = [
      ...(p.featuredImage ? [p.featuredImage.url] : []),
      ...p.images.nodes.map((i) => i.url),
    ].filter((u, i, arr) => u.startsWith('https://') && arr.indexOf(u) === i)
    const photosDeVariantes = new Set(p.variants.nodes.map((v) => v.image?.url).filter(Boolean))
    const visibles = variantesVisibles(p.variants.nodes)
    counters.skippedHidden += p.variants.nodes.length - visibles.length

    for (const v of visibles) {
      const mainImage = (v.image?.url?.startsWith('https://') && v.image.url) || productImages[0]
      if (!mainImage) {
        counters.skippedNoImage++
        continue
      }

      const isSale = v.compareAtPrice != null && parseFloat(v.compareAtPrice) > parseFloat(v.price)
      const price = formatGooglePrice(isSale ? v.compareAtPrice! : v.price)
      const salePrice = isSale ? formatGooglePrice(v.price) : null
      if (!price) {
        counters.skippedNoPrice++
        continue
      }

      // Jamais la photo d'un autre parfum : le Blood Orange montrait le Cola.
      const additional = productImages.filter((u) => u !== mainImage && !photosDeVariantes.has(u)).slice(0, 10)
      const title = titreGoogle(p, v.selectedOptions ?? [])
      // La fiche s'ouvre sur cette variante : bon prix, bonne photo, bon stock.
      const link = `${fiche}?variant=${numericId(v.id)}`
      const sku = v.sku?.trim() || null
      const gtin = isValidGtin(v.barcode) ? v.barcode.trim() : null
      const inStock = v.availableForSale === true

      const id = `<g:id>${escapeXml(sku ?? numericId(v.id))}</g:id>`
      if (inStock && (v.sellableOnlineQuantity ?? 0) > 0) {
        enBoutique.push(`    <item>${id}<g:store_code>${CODE_MAGASIN}</g:store_code><g:availability>in_stock</g:availability></item>`)
      }

      const fields = [
        id,
        `<g:item_group_id>${escapeXml(groupId)}</g:item_group_id>`,
        `<title>${cdata(title)}</title>`,
        `<g:description>${cdata(description)}</g:description>`,
        `<link>${escapeXml(link)}</link>`,
        `<g:image_link>${escapeXml(mainImage)}</g:image_link>`,
        ...additional.map((u) => `<g:additional_image_link>${escapeXml(u)}</g:additional_image_link>`),
        `<g:availability>${inStock ? 'in_stock' : 'out_of_stock'}</g:availability>`,
        `<g:price>${price}</g:price>`,
        ...(salePrice ? [`<g:sale_price>${salePrice}</g:sale_price>`] : []),
        `<g:brand>${cdata(brand)}</g:brand>`,
        ...(gtin ? [`<g:gtin>${gtin}</g:gtin>`] : []),
        ...(sku ? [`<g:mpn>${escapeXml(sku)}</g:mpn>`] : []),
        // identifier_exists=no UNIQUEMENT si ni gtin ni (brand+mpn)
        ...(!gtin && !sku ? ['<g:identifier_exists>no</g:identifier_exists>'] : []),
        `<g:condition>new</g:condition>`,
        // Lot composé par la boutique (19/10/2026, accord de Claude Gestion) :
        // Google ne le compare pas aux fiches de ses composants.
        ...(v.requiresComponents ? ['<g:is_bundle>yes</g:is_bundle>'] : []),
        ...(() => {
          const cat = googleCategoryFor(p.productType)
          return cat ? [`<g:google_product_category>${cat}</g:google_product_category>`] : []
        })(),
        ...(p.productType ? [`<g:product_type>${cdata(p.productType)}</g:product_type>`] : []),
      ]
      items.push(`    <item>\n      ${fields.join('\n      ')}\n    </item>`)
      counters.items++
    }
  }

  const rss = (titre: string, description: string, lignes: string[]) => `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${titre}</title>
    <link>${escapeXml(base)}</link>
    <description>${description}</description>
${lignes.join('\n')}
  </channel>
</rss>
`
  return {
    xml: rss('BodyStart Nutrition', 'Compléments alimentaires sport et santé. BodyStart Nutrition, Coignières (78). Whey, créatine, vitamines, accompagnement en boutique.', items),
    // Ni prix (le même qu'en ligne), ni pickup_method, ni pickup_sla : Google ne
    // dit pas que « same day » suit les horaires de la fiche (23/12/2026).
    stock: rss('BodyStart Nutrition, stock de Coignières', 'Articles du site en stock dans la boutique de Coignières (78).', enBoutique),
    counters,
  }
}
