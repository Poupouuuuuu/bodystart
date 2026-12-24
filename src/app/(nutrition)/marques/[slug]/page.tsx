import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { renderInline } from '@/components/blog/ArticleRenderer'
import TeteListe from '@/components/liste/TeteListe'
import { ProductCardShop } from '@/components/product/ProductCardShop'
import { ordonnerMarque, PAGES_MARQUES } from '@/content/marques'
import { lireEtats, texteSelonStock, texteSimple } from '@/lib/blog-produits'
import { offresDesCartes } from '@/lib/offres-cartes'
import { buildPageMetadata } from '@/lib/seo'
import { getProducts } from '@/lib/shopify'
import { stocksDeMarque } from '@/lib/shopify/stock-marque'
import { frenchSpacing } from '@/lib/typo'

export const revalidate = 3600
export const dynamicParams = false

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bodystart.vercel.app').replace(/\/$/, '')
type Params = { params: Promise<{ slug: string }> }

export const generateStaticParams = () => PAGES_MARQUES.map(({ slug }) => ({ slug }))

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params
  const m = PAGES_MARQUES.find((x) => x.slug === slug)
  return m ? buildPageMetadata({ path: `/marques/${m.slug}`, title: m.metaTitle, description: m.metaDescription }) : {}
}

/**
 * Page d'une marque : ses produits publiés sur le site et en stock, protéines en
 * tête, les plus en stock d'abord dans chaque groupe (ordonnerMarque). Rien en stock : la page garde ses textes.
 */
export default async function PageMarque({ params }: Params) {
  const { slug } = await params
  const m = PAGES_MARQUES.find((x) => x.slug === slug)
  if (!m) notFound()
  const [{ nodes }, stocks] = await Promise.all([
    getProducts({ query: `vendor:'${m.vendor}'`, first: 100, offres: offresDesCartes() }).catch(() => ({ nodes: [] })),
    stocksDeMarque(m.vendor),
  ])
  // La recherche Shopify est large (« DY ») : la marque est comparée à l'identique.
  const produits = ordonnerMarque(nodes.filter((p) => p.vendor === m.vendor && p.availableForSale !== false && !p.carte?.epuise), stocks)
  const suivis = [...JSON.stringify(m.faq).matchAll(/\{\{(?:enstock|epuise):([a-z0-9-]+)\}\}/g)].map((x) => x[1])
  const etats = await lireEtats(suivis)
  const faq = m.faq.map(({ q, a }) => ({ q, a: texteSelonStock(a, etats) }))
  const url = `${SITE_URL}/marques/${m.slug}`
  const jsonLd = [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: m.vendor, item: url },
      ],
    },
    {
      '@type': 'CollectionPage',
      name: m.h1,
      description: m.metaDescription,
      url,
      about: { '@type': 'Brand', name: m.vendor },
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: produits.length,
        itemListElement: produits.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.title, url: `${SITE_URL}/products/${p.handle}` })),
      },
    },
    // Mot pour mot les questions affichées plus bas (règle Google).
    { '@type': 'FAQPage', mainEntity: faq.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: texteSimple(a) } })) },
  ]
  const section = 'pleine-largeur pt-[clamp(44px,5vw,76px)]'
  return (
    <div className="pb-[clamp(44px,5vw,76px)]">
      {jsonLd.map((d) => (
        <script key={d['@type']} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', ...d }) }} />
      ))}
      <TeteListe fil={[{ label: 'Accueil', href: '/' }, { label: 'Marques' }, { label: m.vendor }]} titre={m.h1} />
      <p className="pleine-largeur mt-4 text-[clamp(17px,1.35vw,20px)] leading-[1.5]">
        <b className="block max-w-[62ch] font-[650]">{frenchSpacing(m.chapeau)}</b>
      </p>

      <section aria-labelledby="titre-marque" className={section}>
        <h2 id="titre-marque" className="text-section">
          {m.vendor}, c&apos;est quoi&nbsp;?
        </h2>
        {m.presentation.map((t) => (
          <p key={t} className="mt-3.5 max-w-[66ch]">
            {renderInline(t)}
          </p>
        ))}
      </section>

      <section aria-labelledby="titre-rayon" className={section}>
        <h2 id="titre-rayon" className="mb-[22px] text-section">
          En rayon en ce moment
        </h2>
        {produits.length > 0 ? (
          <div className="grid grid-cols-2 gap-x-grille gap-y-7 min-[761px]:grid-cols-3 min-[1061px]:grid-cols-4">
            {produits.map((p) => (
              <ProductCardShop key={p.id} product={p} />
            ))}
          </div>
        ) : (
          <p className="max-w-[66ch] text-[18px]">En rupture pour le moment. Appelle-nous au 07&nbsp;61&nbsp;84&nbsp;75&nbsp;80 pour savoir si ça revient.</p>
        )}
        {m.comptoir && <p className="mt-6 max-w-[66ch] text-ink-mute">{frenchSpacing(m.comptoir)}</p>}
      </section>

      <section aria-labelledby="titre-pourquoi" className={section}>
        <h2 id="titre-pourquoi" className="text-section">
          Pourquoi l&apos;acheter chez nous
        </h2>
        <ul className="mt-4 max-w-[72ch] border-t border-ligne">
          {m.pourquoi.map((t) => (
            <li key={t} className="border-b border-ligne py-4">
              {renderInline(t)}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="questions" className={`${section} grid gap-x-[clamp(24px,6vw,96px)] gap-y-4 min-[761px]:grid-cols-[5fr_7fr]`}>
        <h2 id="questions" className="text-section">
          Questions fréquentes
        </h2>
        <div className="border-t border-ligne">
          {faq.map(({ q, a }, i) => (
            <details key={q} open={i === 0} className="volet-fiche border-b border-ligne">
              <summary>
                <h3 className="font-sans text-[17px] font-[650] leading-snug">{frenchSpacing(q)}</h3>
              </summary>
              <p className="max-w-[66ch] pb-6">{renderInline(a)}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  )
}
