// « En rayon aujourd'hui : … des marques … » (/stores et page Yvelines, Digital et
// Gestion, 26/12/2026) : ce qu'une IA ou un client cherche pour « où acheter de la
// whey près de Trappes ». Calculé depuis les produits du site en stock, OstroVit exclu,
// et sans les fins de série (étiquette « arrete ») : on n'annonce pas une marque qui part.
//
// Pur, sans réseau. Testé dans en-rayon.test.ts.
import { PAGES_MARQUES, pageDeMarque } from '@/content/marques'
import { getCategoryPage, typesDuRayon } from './categories'
import { RAYONS_MENU, type LienMenu } from './menu'
import { horsAccueil } from './vedettes'

export interface ProduitEnRayon {
  vendor?: string | null
  productType?: string | null
  tags?: string[] | null
  availableForSale?: boolean
  isGiftCard?: boolean | null
  carte?: { epuise?: true } | null
}

export interface EnRayon {
  rayons: LienMenu[]
  marques: { label: string; href: string | null }[]
}

const MAISON = /^bodystart/i
const porte = (p: ProduitEnRayon, tag: string) => (p.tags ?? []).some((t) => t.trim().toLowerCase() === tag)

/** Rayons de compléments du menu, dans son ordre. Les gainers ont leur page, hors du rayon Protéines. */
const RAYONS = RAYONS_MENU.flatMap((r) => {
  const slug = r.href.startsWith('/categories/') ? r.href.slice('/categories/'.length) : null
  if (!slug) return []
  const gainers = slug === 'gainers'
  const page = getCategoryPage(gainers ? 'proteines' : slug)
  if (!page) return []
  const types = typesDuRayon(page)
  const dedans = (p: ProduitEnRayon) => types.includes(p.productType ?? '') && (page.slug !== 'proteines' || porte(p, 'gainer') === gainers)
  return [{ label: r.label.charAt(0).toLowerCase() + r.label.slice(1), href: r.href, dedans }]
})

/** null : rien à dire (Shopify illisible, ou aucun produit en stock). */
export function enRayon(produits: readonly ProduitEnRayon[]): EnRayon | null {
  const presents = produits.filter((p) => p.availableForSale !== false && !p.carte?.epuise && !p.isGiftCard && !porte(p, 'arrete') && !horsAccueil(p) && RAYONS.some((r) => r.dedans(p)))
  const nombre = new Map<string, number>()
  for (const p of presents) {
    const marque = (p.vendor ?? '').trim()
    if (marque && !MAISON.test(marque)) nombre.set(marque, (nombre.get(marque) ?? 0) + 1)
  }
  if (nombre.size === 0) return null
  const pages = new Map(PAGES_MARQUES.map((m) => [m.slug, `/marques/${m.slug}`]))
  return {
    rayons: RAYONS.filter((r) => presents.some(r.dedans)).map(({ label, href }) => ({ label, href })),
    // Les plus présentes d'abord.
    marques: [...nombre].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).map(([label]) => ({ label, href: pages.get(pageDeMarque(label)?.slug ?? '') ?? null })),
  }
}
