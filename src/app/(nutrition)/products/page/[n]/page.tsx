import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { getCatalogue } from '@/lib/shopify/catalogue'
import { nombreDePages, numeroDePage, ordreCatalogue, pageCatalogue } from '@/lib/catalogue'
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
  const ordre = ordreCatalogue(products)
  const items = pageCatalogue(ordre, n)
  if (!items) notFound()
  const pages = nombreDePages(ordre.length)

  return (
    <div className="bg-canvas min-h-screen">
      {/* Mobile : bandeau resserré comme /products (28/11/2026), H1 inchangé. */}
      <section className="saison-bandeau pt-5 pb-2 max-md:!mb-0 max-md:!pb-8 md:pt-12 md:pb-6">
        <div className="container">
          <p className="mb-3 hidden text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute md:block">Catalogue</p>
          <h1 className="font-display text-[28px] font-extrabold leading-[1.05] tracking-tight text-spruce md:text-[44px]">
            Tous les produits
          </h1>
          <p className="mt-1 text-[14px] text-ink-mute md:mt-3 md:text-[15px]">
            Page {n} sur {pages}.{' '}
            <Link
              href="/products"
              className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-spruce underline underline-offset-4 hover:text-fresh-deep"
            >
              Filtrer par rayon ou par objectif
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </p>
        </div>
      </section>

      <section className="pt-2 pb-16 md:pt-0 md:pb-20">
        <div className="container">
          <div className="grid grid-cols-2 gap-x-[3px] gap-y-7 md:grid-cols-3 md:gap-y-9 lg:grid-cols-4">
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
      </section>
    </div>
  )
}
