import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getProducts } from '@/lib/shopify'
import { offresDesCartes } from '@/lib/offres-cartes'
import { availableFirst } from '@/lib/product-order'
import type { ShopifyProduct } from '@/lib/shopify/types'
import { buildPageMetadata } from '@/lib/seo'
import { CATEGORY_PAGES, getCategoryPage, typesDuRayon } from '@/lib/categories'
import ListeProduits from '@/components/liste/ListeProduits'
import ListeLiens from '@/components/liste/ListeLiens'
import PageSousRayon from '@/components/liste/PageSousRayon'
import TeteListe from '@/components/liste/TeteListe'
import AutresEnBoutique from '@/components/liste/AutresEnBoutique'
import BoutiqueConseil from '@/components/conseil/BoutiqueConseil'
import SansCoupure from '@/components/ui/SansCoupure'
import { catalogueDuSite } from '@/lib/shopify/recherche'
import { RAYONS_AVEC_BLOC } from '@/lib/en-boutique'
import { liensComposerPreWorkout, type LigneComposer } from '@/lib/composer-pre-workout'
import { PICKUP_PROMISE } from '@/lib/shipping'
import { nomsEnStock } from '@/lib/comparatif'
import { contenuSousRayon } from '@/lib/shopify/sous-rayon'
import { descriptionSousRayon, getSousRayon, SOUS_RAYONS, titreSousRayon } from '@/lib/sous-rayons'
import { frenchSpacing } from '@/lib/typo'
import { VILLES_DESSERVIES } from '@/lib/zone-locale'
import { renderInline } from '@/components/blog/ArticleRenderer'
import { texteSimple } from '@/lib/blog-produits'

const minutesDepuis = (nom: string) => VILLES_DESSERVIES.find((v) => v.nom === nom)?.minutes

// Pages catégories SEO : 1 URL indexable par famille de produits (les filtres
// `?cat=` de /products restent du confort client-side, non indexable).
export const revalidate = 3600

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bodystart.vercel.app').replace(/\/$/, '')

export function generateStaticParams() {
  return [...CATEGORY_PAGES, ...SOUS_RAYONS].map((c) => ({ slug: c.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  // Famille de protéines (gainers, clear whey, whey isolate) : « en stock » et les noms viennent du stock.
  const sousRayon = getSousRayon(slug)
  if (sousRayon) {
    const { produits, enStock, lignes } = await contenuSousRayon(sousRayon)
    const title = titreSousRayon(sousRayon, enStock)
    return {
      ...buildPageMetadata({
        path: `/categories/${slug}`,
        title,
        description: descriptionSousRayon(sousRayon, enStock ? nomsEnStock(produits, sousRayon) : [], lignes.length > 1),
      }),
      title: { absolute: title },
    }
  }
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
    // Ventes Shopify (BEST_SELLING, défaut de getProducts), annoncées « Les plus
    // vendus » : tous les types du rayon ensemble, sans ordre à la main. Épuisés
    // en fin de grille, même règle que /products (décision Adam 2026-07).
    const query = types.map((t) => `product_type:'${t}'`).join(' OR ')
    const res = await getProducts({ query, first: 100, offres: offresDesCartes() })
    return availableFirst(res.nodes)
  } catch {
    return []
  }
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const sousRayon = getSousRayon(slug)
  if (sousRayon) return <PageSousRayon sousRayon={sousRayon} siteUrl={SITE_URL} />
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
          acceptedAnswer: { '@type': 'Answer', text: frenchSpacing(texteSimple(a)) },
        })),
      }
    : null

  const autresRayons = CATEGORY_PAGES.filter((c) => c.slug !== cat.slug)
  const lien = 'underline underline-offset-[3px]'

  return (
    <div className="pb-[clamp(44px,5vw,76px)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }} />
      {faqJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      )}

      <TeteListe
        fil={[{ label: 'Accueil', href: '/' }, { label: 'Produits', href: '/products' }, { label: cat.label }]}
        titre={cat.h1}
      />

      {/* Rayon vendu au comptoir (pré-workouts, décision de Gestion du
          18/11/2026) : texte de la page puis carte boutique (adresse, horaires,
          statut en direct, itinéraire, appel), avant la liste. */}
      {cat.enBoutique && (
        <section
          aria-labelledby="en-boutique"
          className="pleine-largeur mt-8 grid items-start gap-x-[60px] gap-y-6 min-[761px]:grid-cols-[5fr_7fr]"
        >
          <div>
            <h2 id="en-boutique" className={TITRE_SECTION}>
              <SansCoupure texte={cat.enBoutique.titre} />
            </h2>
            <p className="mt-3.5 max-w-[46ch]">{frenchSpacing(cat.enBoutique.texte)}</p>
          </div>
          <div className="max-w-[620px]">
            <BoutiqueConseil />
          </div>
        </section>
      )}

      {/* Rayon vendu au comptoir et rien en ligne : ni grille vide ni « (0) »,
          l'encadré boutique plus haut suffit. */}
      {(products.length > 0 || !cat.enBoutique) && (
        <h2 className="sr-only">
          Tous nos produits {cat.label.toLowerCase()} ({products.length})
        </h2>
      )}
      {products.length > 0 ? (
        <ListeProduits produits={products} rayon={cat.slug} />
      ) : cat.enBoutique ? null : (
        <p className="pleine-largeur py-11 text-[18px]">
          Le rayon se remplit. Passe nous voir en boutique ou{' '}
          <Link href="/products" className={lien}>
            parcours tout le catalogue
          </Link>
          .
        </p>
      )}

      {RAYONS_AVEC_BLOC.includes(cat.slug) && <AutresEnBoutique className="mt-[clamp(44px,5vw,76px)]" />}

      {/* Texte du rayon, en entier, sous la grille (maquette du 22/12/2026). */}
      <section
        aria-labelledby="bien-choisir"
        className="pleine-largeur grid gap-x-[clamp(24px,6vw,96px)] gap-y-6 pt-[clamp(52px,6vw,90px)] min-[761px]:grid-cols-[5fr_7fr]"
      >
        <h2 id="bien-choisir" className={TITRE_SECTION}>
          {cat.titreConseil}
        </h2>
        <div>
          {cat.intro.map((paragraph) => (
            <p key={paragraph.slice(0, 24)} className="mb-3.5 max-w-[66ch]">
              {frenchSpacing(paragraph)}
            </p>
          ))}
          {/* Rayons cherchés en local : stock à Coignières et trajet réel depuis
              Saint-Quentin-en-Yvelines (lib/zone-locale), lien vers la page zone. */}
          {cat.blocLocal && (
            <p className="mb-3.5 max-w-[66ch]">
              <strong className="font-[650]">En rayon à Coignières</strong>
              {frenchSpacing(
                `, dans l'agglomération de Saint-Quentin-en-Yvelines (environ ${minutesDepuis('Trappes')} min depuis Trappes, ${minutesDepuis('Montigny-le-Bretonneux')} min depuis Montigny-le-Bretonneux, hors heures de pointe). ${PICKUP_PROMISE.long}. `
              )}
              <Link href="/complements-alimentaires-yvelines#villes" className={`${lien} py-3`}>
                Trajet depuis ta ville
              </Link>
            </p>
          )}
          {/* Absente d'un rayon vendu au comptoir : l'encadré boutique le dit déjà. */}
          {!cat.enBoutique && (
            <p className="max-w-[66ch]">
              Tout le rayon est aussi en boutique à Coignières (78), avec du conseil gratuit{'\u00a0'}:{' '}
              <Link href="/stores" className={`${lien} py-3`}>
                infos et horaires
              </Link>
            </p>
          )}

          {cat.slug === 'proteines' && (
            <ListeLiens
              titre="Comparer une famille"
              liens={SOUS_RAYONS.map((r) => ({ href: `/categories/${r.slug}`, label: r.label, suite: r.comparaison }))}
            />
          )}
          <ListeLiens
            titre="Nos choix dans ce rayon"
            liens={cat.featured.map((f) => ({ href: `/products/${f.handle}`, label: f.label }))}
          />
          {/* Pour composer le tien (rayon vendu au comptoir) : une ligne par
              ingrédient en stock, bloc absent si tout est épuisé. */}
          {cat.composer && (
            <ListeLiens
              titre={cat.composer.titre}
              texte={cat.composer.texte}
              liens={composer.map((l) => ({ href: `/products/${l.handle}`, label: l.libelle, suite: l.titre }))}
            />
          )}
          <ListeLiens
            titre="Nos guides pour bien choisir"
            liens={cat.guides.map((g) => ({ href: `/blog/${g.slug}`, label: g.label }))}
          />
        </div>
      </section>

      {/* FAQ visible (= schema FAQPage) : <details>, tout est dans le HTML. */}
      {cat.faq && cat.faq.length > 0 && (
        <section
          aria-labelledby="questions"
          className="pleine-largeur grid gap-x-[clamp(24px,6vw,96px)] gap-y-4 pt-[clamp(44px,5vw,76px)] min-[761px]:grid-cols-[5fr_7fr]"
        >
          <h2 id="questions" className={TITRE_SECTION}>
            {frenchSpacing(`${cat.label} : questions fréquentes`)}
          </h2>
          <div className="self-start border-t border-ligne">
            {cat.faq.map(({ q, a }, i) => (
              <details key={q} open={i === 0} className="volet-fiche border-b border-ligne">
                <summary>
                  <h3 className="font-sans text-[17px] font-[650] leading-snug">{frenchSpacing(q)}</h3>
                </summary>
                <p className="max-w-[66ch] pb-6">{renderInline(a)}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      <nav aria-labelledby="autres-rayons" className="pleine-largeur pt-[clamp(44px,5vw,76px)]">
        <h2 id="autres-rayons" className={TITRE_SECTION}>
          Les autres rayons
        </h2>
        <ul className="mt-5 flex flex-wrap gap-2">
          {autresRayons.map((r) => (
            <li key={r.slug}>
              <Link href={`/categories/${r.slug}`} className="onglet inline-flex items-center">
                {r.label}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/products" className="onglet inline-flex items-center">
              Tous les produits
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  )
}

const TITRE_SECTION = 'text-section'
