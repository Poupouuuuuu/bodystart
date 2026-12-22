import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getCatalogue } from '@/lib/shopify/catalogue'
import { nombreDePages, numeroDePage, ordreRecommande, pageCatalogue } from '@/lib/catalogue'
import TeteListe from '@/components/liste/TeteListe'
import { ProductCardShop } from '@/components/product/ProductCardShop'
import PaginationCatalogue from '@/components/product/PaginationCatalogue'
import { buildPageMetadata } from '@/lib/seo'

// Pages 2, 3… de « Tous les produits » (SEO 2, lib/catalogue) : même liste et
// même ordre que la vue par défaut de /products, 12 cartes par page, rendues
// côté serveur avec leur propre canonical. ISR comme /products. Page 1 =
// /products ; /products/page/1 et toute page au-delà de la dernière : 404.
export const revalidate = 60

type Props = { params: Promise<{ n: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const n = numeroDePage((await params).n)
  if (!n) return {}
  return buildPageMetadata({
    path: `/products/page/${n}`,
    title: `Tous les produits, page ${n}`,
    description: `Page ${n} du catalogue BodyStart Nutrition : protéines, créatine, vitamines, snacks et accessoires, en stock à Coignières (78) et livrés partout en France.`,
  })
}

export default async function CataloguePage({ params }: Props) {
  const n = numeroDePage((await params).n)
  if (!n) notFound()
  const { products, stockByProductId } = await getCatalogue()
  const ordre = ordreRecommande(products)
  const items = pageCatalogue(ordre, n)
  if (!items) notFound()
  const pages = nombreDePages(ordre.length)

  return (
    <div className="pb-[clamp(44px,5vw,76px)]">
      <TeteListe
        fil={[
          { label: 'Accueil', href: '/' },
          { label: 'Tous les produits', href: '/products' },
          { label: `Page ${n}` },
        ]}
        titre="Tous les produits"
      />
      <div className="pleine-largeur">
        <p className="mb-4 mt-2 flex flex-wrap items-center gap-x-4 text-[15px] text-ink-mute">
          Page {n} sur {pages}
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center font-medium text-ink underline underline-offset-[3px]"
          >
            Filtrer par rayon ou par parfum
          </Link>
        </p>
        <div className="grid grid-cols-2 gap-x-grille gap-y-7 md:grid-cols-3 md:gap-y-[34px] min-[1061px]:grid-cols-4">
          {items.map((product, i) => (
            <ProductCardShop
              key={product.id}
              product={product}
              stockAtStore={stockByProductId[product.id]}
              prioritaire={i < 2}
            />
          ))}
        </div>
        <PaginationCatalogue page={n} pages={pages} />
      </div>
    </div>
  )
}
