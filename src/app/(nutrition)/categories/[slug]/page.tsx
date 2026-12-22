import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight, BookOpen, MapPin, Store } from 'lucide-react'
import { getProducts } from '@/lib/shopify'
import { offresDesCartes } from '@/lib/offres-cartes'
import { availableFirst } from '@/lib/product-order'
import type { ShopifyProduct } from '@/lib/shopify/types'
import { buildPageMetadata } from '@/lib/seo'
import { CATEGORY_PAGES, getCategoryPage, typesDuRayon } from '@/lib/categories'
import GrilleCategorie from '@/components/product/GrilleCategorie'
import PastillesFiltres from '@/components/product/PastillesFiltres'
import ReadMore from '@/components/ui/ReadMore'
import BoutiqueConseil from '@/components/conseil/BoutiqueConseil'
import { catalogueDuSite } from '@/lib/shopify/recherche'
import { liensComposerPreWorkout, type LigneComposer } from '@/lib/composer-pre-workout'
import { PICKUP_PROMISE } from '@/lib/shipping'
import { frenchSpacing } from '@/lib/typo'
import { VILLES_DESSERVIES } from '@/lib/zone-locale'

const minutesDepuis = (nom: string) => VILLES_DESSERVIES.find((v) => v.nom === nom)?.minutes

// Pages catégories SEO : 1 URL indexable par famille de produits (les filtres
// `?cat=` de /products restent du confort client-side, non indexable).
export const revalidate = 3600

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bodystart.vercel.app').replace(/\/$/, '')

export function generateStaticParams() {
  return CATEGORY_PAGES.map((c) => ({ slug: c.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const cat = getCategoryPage(slug)
  if (!cat) return {}
  return buildPageMetadata({
    path: `/categories/${cat.slug}`,
    title: cat.metaTitle,
    description: cat.metaDescription,
  })
}

async function getCategoryProducts(types: string[]): Promise<ShopifyProduct[]> {
  try {
    // Base BEST_SELLING (défaut de getProducts) + épuisés relégués en fin de
    // grille — même règle que /products (décision Adam 2026-07). Rayon de
    // plusieurs types : le premier d'abord (les barres avant les boissons).
    const query = types.map((t) => `product_type:'${t}'`).join(' OR ')
    const res = await getProducts({ query, first: 100, offres: offresDesCartes() })
    const rang = (p: ShopifyProduct) => types.indexOf(p.productType ?? '')
    return availableFirst(types.length > 1 ? [...res.nodes].sort((a, b) => rang(a) - rang(b)) : res.nodes)
  } catch {
    return []
  }
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const cat = getCategoryPage(slug)
  if (!cat) notFound()

  const products = await getCategoryProducts(typesDuRayon(cat))
  // Liens « Pour composer le tien » : calculés sur le stock, aucun si le catalogue est illisible.
  let composer: LigneComposer[] = []
  if (cat.composer) {
    try {
      composer = liensComposerPreWorkout(await catalogueDuSite())
    } catch {
      composer = []
    }
  }

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Produits', item: `${SITE_URL}/products` },
      { '@type': 'ListItem', position: 3, name: cat.label, item: `${SITE_URL}/categories/${cat.slug}` },
    ],
  }

  const collectionJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: cat.h1,
    description: cat.metaDescription,
    url: `${SITE_URL}/categories/${cat.slug}`,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: products.length,
      itemListElement: products.slice(0, 30).map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: p.title,
        url: `${SITE_URL}/products/${p.handle}`,
      })),
    },
  }

  // FAQPage : MOT POUR MOT la FAQ visible plus bas (règle Google).
  const faqJsonLd = cat.faq?.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: cat.faq.map(({ q, a }) => ({
          '@type': 'Question',
          name: frenchSpacing(q),
          acceptedAnswer: { '@type': 'Answer', text: frenchSpacing(a) },
        })),
      }
    : null

  return (
    <div className="bg-canvas min-h-screen">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }} />
      {faqJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      )}

      {/* Fil d'Ariane et titre : section à part, fond du thème pendant une
          période décorée (saison-bandeau), rien hors période. */}
      <section className="saison-bandeau">
        <div className="container pt-12 md:pt-16">
          <nav aria-label="Fil d'ariane" className="mb-8 text-[12px] font-semibold text-ink-mute">
            <ol className="flex flex-wrap items-center gap-2">
              <li><Link href="/" className="-mx-2.5 -my-3.5 inline-flex min-h-[44px] items-center px-2.5 hover:text-spruce transition-colors">Accueil</Link></li>
              <li aria-hidden="true">/</li>
              <li><Link href="/products" className="-mx-2.5 -my-3.5 inline-flex min-h-[44px] items-center px-2.5 hover:text-spruce transition-colors">Produits</Link></li>
              <li aria-hidden="true">/</li>
              <li className="text-spruce" aria-current="page">{cat.label}</li>
            </ol>
          </nav>
          <h1 className="max-w-[760px] font-display text-[32px] md:text-[44px] font-extrabold text-spruce leading-[1.05] tracking-tight mb-5">
            {frenchSpacing(cat.h1)}
          </h1>
        </div>
      </section>

      <div className="container pb-12 md:pb-16">
        {/* Mobile : les autres rayons en pastilles qui défilent (liens vers
            leur page), le rayon courant en premier, marqué. Hors du bandeau :
            le thème de saison y recolore les liens. */}
        <PastillesFiltres
          className="mb-6 pt-5 lg:hidden"
          libelle="Rayons"
          pastilles={[cat, ...CATEGORY_PAGES.filter((c) => c.slug !== cat.slug)].map((c) => ({
            cle: c.slug,
            libelle: c.label,
            actif: c.slug === cat.slug,
            href: `/categories/${c.slug}`,
          }))}
        />
        {/* Intro answer-first */}
        <div className="max-w-[760px] mb-10">
          {/* MOBILE FIRST : l'intro (2-3 paragraphes) repoussait les produits a
              plus d'un ecran sur telephone -> repliee a ~7 lignes sous md, avec
              « Lire la suite ». Le texte reste entier dans le DOM (SEO, a11y). */}
          <ReadMore>
            {cat.intro.map((paragraph) => (
              <p key={paragraph.slice(0, 24)} className="text-ink-mute text-[16px] leading-[1.7] mb-4">
                {frenchSpacing(paragraph)}
              </p>
            ))}
          </ReadMore>
        </div>

        {/* Rayon vendu au comptoir (pré-workouts, décision de Gestion du
            18/11/2026) : texte de la page puis carte boutique (adresse,
            horaires, statut en direct, itinéraire, appel). */}
        {cat.enBoutique && (
          <section aria-labelledby="en-boutique" className="mb-10 max-w-[760px]">
            <h2 id="en-boutique" className="font-display text-[22px] font-extrabold text-spruce tracking-tight mb-3">
              {cat.enBoutique.titre}
            </h2>
            <p className="text-[15px] leading-[1.7] text-ink/90 mb-5">{frenchSpacing(cat.enBoutique.texte)}</p>
            <BoutiqueConseil />
          </section>
        )}

        {/* Rayons cherchés en local : stock à Coignières et trajet réel depuis
            Saint-Quentin-en-Yvelines (lib/zone-locale), lien vers la page zone. */}
        {cat.blocLocal && (
          <div className="flex items-start gap-3 bg-sage/60 rounded-2xl p-5 mb-10 max-w-[760px]">
            <MapPin className="w-5 h-5 flex-shrink-0 mt-0.5 text-spruce" aria-hidden="true" />
            <p className="text-[14.5px] leading-[1.65] text-ink/90">
              <strong className="font-semibold text-spruce">En rayon à Coignières</strong>
              {frenchSpacing(
                `, dans l'agglomération de Saint-Quentin-en-Yvelines (environ ${minutesDepuis('Trappes')} min depuis Trappes, ${minutesDepuis('Montigny-le-Bretonneux')} min depuis Montigny-le-Bretonneux, hors heures de pointe). ${PICKUP_PROMISE.long}. `
              )}
              <Link
                href="/complements-alimentaires-yvelines#villes"
                className="py-3 font-semibold text-spruce underline underline-offset-4 hover:text-fresh-deep"
              >
                Trajet depuis ta ville
              </Link>
            </p>
          </div>
        )}

        {/* Nos choix (maillage produits phares) ; rien si la sélection est vide */}
        {cat.featured.length > 0 && (
          <div className="bg-white rounded-2xl border border-spruce/10 p-6 md:p-7 mb-12 max-w-[760px]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute mb-3">
              Nos choix dans ce rayon
            </p>
            <ul className="space-y-2.5">
              {cat.featured.map((f) => (
                <li key={f.handle}>
                  <Link
                    href={`/products/${f.handle}`}
                    className="inline-flex min-h-[44px] items-center gap-2 text-[15px] font-semibold text-spruce hover:text-fresh transition-colors"
                  >
                    <ArrowRight className="w-4 h-4 flex-shrink-0" />
                    {f.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Pour composer le tien (rayon vendu au comptoir) : une ligne par
            ingrédient en stock, bloc absent si tout est épuisé. */}
        {cat.composer && composer.length > 0 && (
          <div className="bg-white rounded-2xl border border-spruce/10 p-6 md:p-7 mb-12 max-w-[760px]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute mb-2">
              {cat.composer.titre}
            </p>
            <p className="text-[14px] leading-[1.6] text-ink/90 mb-3">{frenchSpacing(cat.composer.texte)}</p>
            <ul className="space-y-1">
              {composer.map((l) => (
                <li key={l.cle}>
                  <Link
                    href={`/products/${l.handle}`}
                    className="inline-flex min-h-[44px] items-center gap-2 text-[15px] text-spruce hover:text-fresh transition-colors"
                  >
                    <ArrowRight className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                    <span>
                      <span className="font-semibold">{l.libelle}</span>
                      <span className="text-ink-mute">{frenchSpacing(` : ${l.titre}`)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Grille produits. Rayon vendu au comptoir et rien en ligne : ni
            grille vide ni « (0) », l'encadré boutique plus haut suffit. */}
        {(products.length > 0 || !cat.enBoutique) && (
          <h2 className="font-display text-[22px] font-extrabold text-spruce tracking-tight mb-6">
            Tous nos produits {cat.label.toLowerCase()} ({products.length})
          </h2>
        )}
        {products.length > 0 ? (
          // Sous-catégories en pastilles au-dessus de la grille (lib/sous-categories).
          <GrilleCategorie products={products} rayon={cat.slug} libelle={cat.label} />
        ) : cat.enBoutique ? null : (
          <p className="text-ink-mute mb-14">
            Le rayon se remplit. Passe nous voir en boutique ou{' '}
            <Link href="/products" className="font-semibold text-spruce hover:underline underline-offset-4">
              parcours tout le catalogue
            </Link>
            .
          </p>
        )}

        {/* FAQ visible (= schema FAQPage) */}
        {cat.faq && cat.faq.length > 0 && (
          <section className="mb-12 max-w-[760px]">
            <h2 className="font-display text-[22px] font-extrabold text-spruce tracking-tight mb-5">
              {cat.label} : questions fréquentes
            </h2>
            <div className="space-y-4">
              {cat.faq.map(({ q, a }) => (
                <div key={q} className="bg-white rounded-xl border border-spruce/10 p-5">
                  <h3 className="font-display font-bold text-[15px] text-spruce mb-2">{frenchSpacing(q)}</h3>
                  <p className="text-[14px] leading-[1.7] text-ink/90">{frenchSpacing(a)}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Guides liés (maillage blog) */}
        {cat.guides.length > 0 && (
          <div className="bg-sage/60 rounded-2xl p-6 md:p-7 mb-10 max-w-[760px]">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-spruce mb-3">
              <BookOpen className="w-4 h-4" /> Nos guides pour bien choisir
            </p>
            <ul className="space-y-2.5">
              {cat.guides.map((g) => (
                <li key={g.slug}>
                  <Link
                    href={`/blog/${g.slug}`}
                    className="inline-flex min-h-[44px] items-center text-[15px] font-semibold text-spruce hover:text-fresh transition-colors"
                  >
                    {g.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Catégories liées + rappel boutique */}
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <span className="text-[12px] font-semibold uppercase tracking-widest text-ink-mute">
            À voir aussi :
          </span>
          {cat.related.map((r) => (
            <Link
              key={r.slug}
              href={`/categories/${r.slug}`}
              className="inline-flex min-h-[44px] items-center bg-white border border-spruce/15 text-spruce text-[13px] font-semibold px-4 rounded-full hover:bg-sage transition-colors"
            >
              {r.label}
            </Link>
          ))}
        </div>
        {/* Texte courant, pas flex : en flex, la phrase se découpait en colonnes sur mobile.
            py-3.5 porte la zone tactile du lien à 44 px sans changer la hauteur de ligne.
            Absente d'un rayon vendu au comptoir : l'encadré boutique le dit déjà. */}
        {!cat.enBoutique && (
          <p className="text-[14px] leading-relaxed text-ink-mute">
            <Store className="mr-2 inline-block h-4 w-4 -translate-y-px align-middle text-spruce" aria-hidden="true" />
            Tout le rayon est aussi en boutique à Coignières (78), avec du conseil gratuit :{' '}
            <Link href="/stores" className="py-3.5 font-semibold text-spruce hover:underline underline-offset-4">
              infos et horaires
            </Link>
          </p>
        )}
      </div>
    </div>
  )
}
