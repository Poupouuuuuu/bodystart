import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import type { MetadataRoute } from 'next'
import { getSitemapProducts } from '@/lib/shopify'
import { isPackProduct } from '@/lib/shopify/bundle'
import { COFFRETS_CHEMIN, coffretsVisibles, estCoffret } from '@/lib/coffrets'
import { CATEGORY_PAGES } from '@/lib/categories'
import { SOUS_RAYONS } from '@/lib/sous-rayons'
import { BLOG_ARTICLES } from '@/content/blog'
import { PAGES_MARQUES } from '@/content/marques'

// Fallback : domaine reel actuel (Vercel), pas un domaine devine.
const BASE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bodystart.vercel.app').replace(/\/$/, '')

// Régénéré toutes les heures (10/10/2026). Sans ça, le sitemap restait figé
// au dernier déploiement : fiches retirées encore listées (404), nouvelles
// fiches absentes.
export const revalidate = 3600

// lastmod : seulement une date réelle (fiche : updatedAt Shopify ; guide :
// dateModified). Pages fixes et catégories sans lastmod : avant, toutes
// portaient la date de génération, signal que Google apprend à ignorer.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: BASE_URL, priority: 1.0, changeFrequency: 'daily' },
    { url: `${BASE_URL}/products`, priority: 0.9, changeFrequency: 'daily' },
    { url: `${BASE_URL}/blog`, priority: 0.85, changeFrequency: 'weekly' },
    { url: `${BASE_URL}/stores`, priority: 0.8, changeFrequency: 'weekly' },
    { url: `${BASE_URL}/complements-alimentaires-coignieres`, priority: 0.8, changeFrequency: 'monthly' },
    { url: `${BASE_URL}/complements-alimentaires-yvelines`, priority: 0.8, changeFrequency: 'monthly' },
    { url: `${BASE_URL}/conseil`, priority: 0.8, changeFrequency: 'monthly' },
    ...(CAGNOTTE_OUVERTE ? [{ url: `${BASE_URL}/cagnotte`, priority: 0.75, changeFrequency: 'monthly' as const }] : []),
    ...(PARTENAIRES_OUVERTS ? [{ url: `${BASE_URL}/partenaires`, priority: 0.7, changeFrequency: 'monthly' as const }] : []),
    { url: `${BASE_URL}/parrainage`, priority: 0.75, changeFrequency: 'monthly' },
    { url: `${BASE_URL}/about`, priority: 0.7, changeFrequency: 'monthly' },
    { url: `${BASE_URL}/pourquoi-bodystart`, priority: 0.7, changeFrequency: 'monthly' },
    // STANDBY 2026-05-23 : /coaching et /vetements hors sitemap (redirect 301 vers /products)
    { url: `${BASE_URL}/faq`, priority: 0.7, changeFrequency: 'monthly' },
    { url: `${BASE_URL}/livraison`, priority: 0.7, changeFrequency: 'monthly' },
    { url: `${BASE_URL}/cgv`, priority: 0.4, changeFrequency: 'yearly' },
    { url: `${BASE_URL}/mentions-legales`, priority: 0.4, changeFrequency: 'yearly' },
    { url: `${BASE_URL}/confidentialite`, priority: 0.4, changeFrequency: 'yearly' },
    { url: `${BASE_URL}/cookies`, priority: 0.3, changeFrequency: 'yearly' },
  ]

  // Pages catégories SEO (registre src/lib/categories.ts)
  const categoryRoutes: MetadataRoute.Sitemap = [...CATEGORY_PAGES, ...SOUS_RAYONS].map((c) => ({
    url: `${BASE_URL}/categories/${c.slug}`,
    priority: 0.85,
    changeFrequency: 'weekly' as const,
  }))

  // Pages de marque (content/marques)
  const marques: MetadataRoute.Sitemap = PAGES_MARQUES.map((m) => ({ url: `${BASE_URL}/marques/${m.slug}`, priority: 0.8, changeFrequency: 'weekly' as const }))

  // Articles de blog — lastModified = dateModified réelle (signal fraîcheur)
  const blogRoutes: MetadataRoute.Sitemap = BLOG_ARTICLES.map((a) => ({
    url: `${BASE_URL}/blog/${a.slug}`,
    priority: 0.75,
    changeFrequency: 'monthly' as const,
    lastModified: new Date(`${a.dateModified}T12:00:00Z`),
  }))

  // Routes produits — fetch dynamique
  // /packs seulement s'il existe un pack publié : sans pack, la page est en
  // noindex (cf. packs/page.tsx) et ne doit pas figurer au sitemap.
  let packRoutes: MetadataRoute.Sitemap = []
  const products = await getSitemapProducts().catch((err) => {
    // Shopify indisponible. Au build : sitemap sans fiches plutôt qu'un
    // déploiement en échec (régénéré dans l'heure). En production : on lève,
    // l'ISR garde la version précédente au lieu de publier un sitemap vide.
    if (process.env.NEXT_PHASE === 'phase-production-build') return []
    throw new Error(`[sitemap] lecture des produits en échec : ${err}`)
  })
  if (products.some(isPackProduct)) {
    packRoutes = [{ url: `${BASE_URL}/packs`, priority: 0.85, changeFrequency: 'weekly' }]
  }
  // /coffrets-noel : ouverte du 2/11 au 24/12 16 h avec au moins un coffret publié,
  // renvoi vers /packs sinon (cf. coffrets-noel/page.tsx).
  if (coffretsVisibles(new Date()) && products.some(estCoffret)) {
    packRoutes.push({ url: `${BASE_URL}${COFFRETS_CHEMIN}`, priority: 0.85, changeFrequency: 'daily' })
  }
  const productRoutes: MetadataRoute.Sitemap = products.map((p) => ({
    url: `${BASE_URL}/products/${p.handle}`,
    priority: 0.75,
    changeFrequency: 'weekly' as const,
    lastModified: new Date(p.updatedAt),
  }))

  return [...staticRoutes, ...packRoutes, ...categoryRoutes, ...marques, ...blogRoutes, ...productRoutes]
}
