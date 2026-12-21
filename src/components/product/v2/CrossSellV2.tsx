'use client'

import Link from 'next/link'
import Image from '@/components/ui/Image'
import { Truck } from 'lucide-react'
import { useCart } from '@/hooks/useCart'
import { formatPrice, cn } from '@/lib/utils'
import { isBundle, getBundleComponentImages } from '@/lib/shopify/bundle'
import { estCoffret } from '@/lib/coffrets'
import { availableFirst } from '@/lib/product-order'
import BundleComposite from '@/components/pack/v2/BundleComposite'
import type { ShopifyProduct } from '@/lib/shopify/types'
import { FREE_SHIPPING_THRESHOLD_CENTS } from '@/lib/shipping'
import { cardPriceOf } from '@/lib/product-price'
import { altImage, altProduit } from '@/lib/alt-produit'

interface CrossSellV2Props {
  products: ShopifyProduct[]
  currentHandle: string
}

const FRANCO_THRESHOLD_CENTS = FREE_SHIPPING_THRESHOLD_CENTS

/**
 * Cross-sell « Souvent achetés avec » + nudge franco (panier moyen +), juste
 * sous la zone d'achat depuis le 28/11/2026 (avant : « Ça va bien avec », en
 * bas de fiche). Sélection inchangée : lib/merchandising (pickComplements).
 * Cf. tech-specs/redesign-v2-direction-artistique.md §B.Fiche produit.7
 *
 * Le nudge franco affiche "Plus que X € pour la livraison offerte" en
 * fonction du subtotal panier en temps reel.
 */
export default function CrossSellV2({ products, currentHandle }: CrossSellV2Props) {
  const { cart } = useCart()
  // Disponibles d'abord : on ne « recommande » un produit épuisé que s'il
  // n'y a pas assez de disponibles pour remplir les 4 cartes.
  const items = availableFirst(products.filter((p) => p.handle !== currentHandle)).slice(0, 4)
  if (items.length === 0) return null

  const subtotalCents = cart?.cost?.subtotalAmount?.amount
    ? Math.round(parseFloat(cart.cost.subtotalAmount.amount) * 100)
    : 0
  const remainingCents = Math.max(0, FRANCO_THRESHOLD_CENTS - subtotalCents)
  const remainingEuros = (remainingCents / 100).toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

  return (
    <section className="bg-canvas">
      {/* Filet : même fond que la zone d'achat juste au-dessus. */}
      <div className="container border-t border-spruce/10 py-10 md:py-18">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-6 md:mb-9">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute mb-3">
              Pour compléter
            </p>
            <h2 className="font-display text-[28px] md:text-[36px] font-extrabold text-spruce leading-[1.1] tracking-tight">
              Souvent achetés avec
            </h2>
          </div>

          {/* Nudge franco (visible uniquement si panier > 0 et < 85 €) */}
          {subtotalCents > 0 && remainingCents > 0 && (
            <div className="inline-flex items-center gap-2 bg-sage text-spruce text-[13px] font-semibold px-4 py-2 rounded-full">
              <Truck className="w-3.5 h-3.5" />
              Plus que {remainingEuros} € pour la livraison offerte
            </div>
          )}
          {subtotalCents > 0 && remainingCents === 0 && (
            <div className="inline-flex items-center gap-2 bg-sage text-spruce text-[13px] font-semibold px-4 py-2 rounded-full">
              <Truck className="w-3.5 h-3.5" />
              Livraison offerte débloquée 🎉
            </div>
          )}
        </div>

        {/* Téléphone : une rangée qui défile au doigt (deux rangées de grandes
            cartes repoussaient la description de ~700 px), grille à partir de sm.
            scroll-px-4 : l'aimantation garde la marge de 16 px à gauche. */}
        <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
          {items.map((product) => {
            const soldOut = product.availableForSale === false
            const productIsBundle = isBundle(product)
            const componentImages = productIsBundle ? getBundleComponentImages(product) : []
            const hasComponents = componentImages.length > 0

            return (
              <Link
                key={product.id}
                href={`/products/${product.handle}`}
                className="group w-[42%] min-w-[150px] shrink-0 snap-start bg-white rounded-2xl border border-spruce/10 overflow-hidden transition-all hover:-translate-y-1 hover:shadow-[0_8px_30px_rgb(var(--color-ombre)/0.08)] sm:w-auto sm:min-w-0"
              >
                <div
                  className="relative w-full aspect-[4/5] bg-cover bg-bottom bg-no-repeat overflow-hidden"
                  style={{ backgroundImage: "url('/bg-vegetal-800.webp')" }}
                >
                  {soldOut && (
                    <span className="absolute top-3 left-3 z-30 inline-flex items-center bg-ink text-white text-[10px] font-semibold px-2.5 py-1 rounded-full shadow-sm">
                      Épuisé
                    </span>
                  )}
                  {hasComponents ? (
                    // Bundle : même visuel que /packs (image du pack ; pour un
                    // coffret, photo carrée sur fond blanc : la pile des pots).
                    <BundleComposite
                      images={componentImages}
                      alt={product.title}
                      variant="card"
                      imagePack={estCoffret(product) ? null : product.featuredImage}
                      sizes="(min-width: 1024px) 25vw, 50vw"
                      className={cn(soldOut && 'opacity-60')}
                    />
                  ) : (
                    <>
                      <div className="absolute inset-0 flex items-end justify-center pb-4">
                        {product.featuredImage ? (
                          <Image
                            src={product.featuredImage.url}
                            alt={altImage(product.featuredImage, altProduit(product))}
                            width={200}
                            height={200}
                            className={cn("relative z-10 w-auto h-[65%] object-contain drop-shadow-2xl transition-transform duration-500 group-hover:scale-110", soldOut && "opacity-60")}
                          />
                        ) : (
                          <div className="relative z-10 w-16 h-16 bg-white/40 rounded-full flex items-center justify-center mb-8">
                            <span className="font-display font-bold text-lg text-white/70">BS</span>
                          </div>
                        )}
                      </div>
                      <div className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-white to-transparent z-0" />
                    </>
                  )}
                </div>
                <div className="p-3.5 sm:p-5">
                  <h3 className="font-display font-bold text-[15px] text-ink leading-tight mb-2 line-clamp-2">
                    {product.title}
                  </h3>
                  {/* MÊME prix que la carte catalogue (lib/product-price) :
                      variante en stock la moins chère, « dès » si les prix
                      varient. minVariantPrice comptait aussi les variantes
                      épuisées : prix affiché introuvable sur la fiche. */}
                  <p className="font-semibold text-[15px] text-spruce">
                    {cardPriceOf(product)?.from && (
                      <span className="mr-1 text-[13px] font-medium text-ink-mute">dès</span>
                    )}
                    {formatPrice(cardPriceOf(product)?.price ?? product.priceRange.minVariantPrice)}
                  </p>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </section>
  )
}
