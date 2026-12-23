import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import PackCardV2 from '@/components/pack/v2/PackCardV2'
import { cn } from '@/lib/utils'
import type { ShopifyProduct } from '@/lib/shopify/types'

export interface TextesRangee {
  surTitre: string
  titre: string
  texte: string
  lien: string
  libelleLien: string
}

/**
 * Rangée de packs de l'accueil : les coffrets de Noël du 2/11 au 24/12 16 h
 * (lib/coffrets), les packs de la boutique le reste de l'année. La page choisit ;
 * sans produit, rien.
 *
 * Mobile : piste horizontale (scroll-snap, sans JS), une carte et un bout de
 * la suivante. Ordinateur : une rangée de 3 ou 4.
 */
export default function RangeePacks({ produits, textes }: { produits: ShopifyProduct[]; textes: TextesRangee }) {
  if (produits.length === 0) return null
  const visibles = produits.slice(0, 4)
  return (
    <section className="bg-canvas">
      <div className="container py-16 md:py-20">
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[560px]">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute">
              {textes.surTitre}
            </p>
            <h2 className="mb-4 font-display text-[32px] font-extrabold leading-[1.05] tracking-tight text-spruce md:text-[42px]">
              {textes.titre}
            </h2>
            <p className="text-[17px] leading-[1.65] text-ink-mute">
              {textes.texte}
            </p>
          </div>
          <Link
            href={textes.lien}
            className="inline-flex min-h-[44px] flex-shrink-0 items-center gap-2 text-[14px] font-semibold text-spruce underline underline-offset-4 transition-colors hover:text-fresh-deep"
          >
            {textes.libelleLien}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div
          role="region"
          aria-label={textes.titre}
          tabIndex={0}
          className={cn(
            '-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:grid lg:gap-6 lg:overflow-visible lg:px-0 lg:pb-0 [&::-webkit-scrollbar]:hidden',
            visibles.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
          )}
        >
          {visibles.map((p) => (
            <div key={p.id} className="flex w-[78%] flex-shrink-0 snap-start sm:w-[45%] lg:w-auto [&>a]:w-full">
              <PackCardV2 product={p} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
