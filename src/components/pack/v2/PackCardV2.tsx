import Image from '@/components/ui/Image'
import Link from 'next/link'
import { ArrowRight, Truck, Package } from 'lucide-react'
import { formatPrice, cn } from '@/lib/utils'
import { getBundleComponentImages } from '@/lib/shopify/bundle'
import { estCoffret } from '@/lib/coffrets'
import BundleComposite from './BundleComposite'
import type { ShopifyProduct, ShopifyMetafield } from '@/lib/shopify/types'
import { COLISSIMO, POINT_RELAIS } from '@/lib/shipping'

interface PackCardV2Props {
  product: ShopifyProduct
  /**
   * Mise en page « à la une » (visuel à gauche, texte à droite) : utilisée
   * par /packs quand UN seul pack est publié — une carte carrée seule dans
   * une grille de 3 colonnes faisait une page qui semblait vide.
   */
  featured?: boolean
  /**
   * Sous 640 px : carte horizontale (photo à gauche, nom, prix et bouton à
   * droite) pour voir un coffret entier au premier écran (/coffrets-noel,
   * 01/12/2026). Au-delà de 640 px, carte habituelle.
   */
  compactMobile?: boolean
}

/** Ce que le prix du pack offre à lui seul, ou null. */
function livraisonDuPack(prix: number): string | null {
  if (prix * 100 >= COLISSIMO.freeFromCents!) return 'Livraison offerte'
  return prix * 100 >= POINT_RELAIS.freeFromCents! ? 'Point relais offert' : null
}

/**
 * Carte pack V2 — page /packs.
 * Cf. tech-specs/redesign-v2-direction-artistique.md §B.Packs
 *
 * Hierarchie visuelle :
 *  - Image du pack sur fond gris (coherence catalogue/cross-sell).
 *  - Titre court, ligne benefice optionnelle (1-2 lignes max, depuis description).
 *  - Nombre de composants ("X produits inclus") deduit du metafield
 *    custom.composition (1 ligne = 1 produit, lignes vides ignorees).
 *    Fallback : "Pack complet" si metafield absent.
 *  - Prix barre (variant.compareAtPrice) + prix pack en sapin.
 *  - Pastille moutarde "Economise X €" si savings > 0.
 *  - Chip sage « Point relais offert » ou « Livraison offerte » selon le prix du pack (lib/shipping).
 *  - CTA "Voir le pack" qui mene a la fiche.
 */
function countComposition(metafields?: ShopifyMetafield[] | null): number | null {
  if (!metafields || metafields.length === 0) return null
  const found = metafields.find(
    (m) => m && m.namespace === 'custom' && m.key === 'composition'
  )
  if (!found?.value) return null
  const lines = found.value
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
  return lines.length > 0 ? lines.length : null
}

function extractShortBenefit(description?: string): string | null {
  if (!description) return null
  // Premiere phrase ou 110 char max — coupe propre sur l'espace.
  const trimmed = description.trim()
  if (trimmed.length === 0) return null
  const firstSentence = trimmed.split(/[.\n]/)[0]?.trim()
  if (firstSentence && firstSentence.length > 0 && firstSentence.length <= 130) {
    return firstSentence
  }
  if (trimmed.length <= 130) return trimmed
  const cut = trimmed.slice(0, 110)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace > 60 ? cut.slice(0, lastSpace) : cut) + '…'
}

export default function PackCardV2({ product, featured = false, compactMobile = false }: PackCardV2Props) {
  const compact = compactMobile && !featured
  const variant = product.variants.nodes[0]
  const soldOut = product.availableForSale === false
  const priceAmount = variant ? parseFloat(variant.price.amount) : 0
  const compareAmount = variant?.compareAtPrice
    ? parseFloat(variant.compareAtPrice.amount)
    : 0
  const hasSavings = compareAmount > priceAmount && priceAmount > 0
  const savingsAmount = hasSavings ? compareAmount - priceAmount : 0
  const currency = variant?.price.currencyCode ?? 'EUR'

  // Visuel : l'image du pack (PNG détouré, proportions réelles, 19/10/2026),
  // sur le fond végétal comme un produit ; la pile des composants ne sert
  // plus que si le pack n'a pas d'image (cf. BundleComposite).
  const componentImages = getBundleComponentImages(product)
  const hasComponents = componentImages.length > 0
  // Coffrets de Noël : photo du coffret quand Shopify en a une (carrée, fond
  // blanc, préparée par Claude Gestion), en pleine case ; posée sur le fond
  // végétal, elle faisait un carré blanc. Sinon les pots des composants.
  const coffret = estCoffret(product)
  const photoCoffret = coffret ? product.featuredImage : null

  // Composants : on prefere le compte des composants Storefront, fallback
  // sur le metafield custom.composition s'il est rempli.
  // Quantités comprises : trois pots du même produit font 3 produits, pas 1.
  const components = hasComponents ? componentImages.reduce((n, c) => n + c.quantity, 0) : countComposition(product.metafields)
  const benefit = extractShortBenefit(product.description)

  const livraisonOfferte = livraisonDuPack(priceAmount)

  return (
    <Link
      href={`/products/${product.handle}`}
      className={cn(
        'carte-produit group flex overflow-hidden rounded-2xl bg-white shadow-card transition-all duration-300 ease-out-expo hover:-translate-y-1.5 hover:shadow-lift',
        featured ? 'flex-col md:flex-row' : compact ? 'flex-row sm:flex-col' : 'flex-col'
      )}
    >
      {/* ─── Visuel ─── */}
      {/* Image du pack sur fond gris (cf. BundleComposite, partagé avec les
       * suggestions sous une fiche et la vignette panier). */}
      <div
        className={cn(
          'relative overflow-hidden',
          featured
            ? 'aspect-square w-full md:aspect-auto md:w-[46%] md:flex-shrink-0 md:min-h-[440px]'
            : compact
              ? 'aspect-square w-[40%] flex-shrink-0 self-start sm:w-full sm:self-auto'
              : 'aspect-square w-full'
        )}
      >
        {/* Si épuisé : badge « Épuisé » (anthracite) ; sinon pastille économies. */}
        {soldOut ? (
          <span className="absolute top-3 left-3 z-30 inline-flex items-center bg-ink text-white text-[10px] font-semibold px-2.5 py-1 rounded-full shadow-sm">
            Épuisé
          </span>
        ) : hasSavings && (
          <div className="absolute top-3 left-3 z-20 rounded-pastille bg-ink px-2 py-1 text-[13px] font-semibold text-white">
            Économise {formatPrice({ amount: savingsAmount.toFixed(2), currencyCode: currency })}
          </div>
        )}

        {photoCoffret ? (
          <Image
            src={photoCoffret.url}
            alt={photoCoffret.altText ?? product.title}
            fill
            sizes={featured ? '(max-width: 768px) 100vw, 560px' : compact ? '(max-width: 640px) 40vw, (max-width: 768px) 50vw, 360px' : '(max-width: 768px) 80vw, 360px'}
            className={cn(
              'bg-white object-cover transition-transform duration-500 group-hover:scale-105',
              soldOut && 'opacity-60'
            )}
          />
        ) : (
          <BundleComposite
            images={componentImages}
            alt={product.title}
            variant="card"
            imagePack={product.featuredImage}
            sizes={featured ? '(max-width: 768px) 100vw, 560px' : compact ? '(max-width: 640px) 40vw, (max-width: 768px) 50vw, 360px' : '(max-width: 768px) 50vw, 360px'}
            className={cn(soldOut && 'opacity-60')}
          />
        )}
      </div>

      {/* ─── Corps ─── */}
      <div className={cn('flex flex-1 flex-col', featured ? 'p-6 md:justify-center md:p-10' : compact ? 'min-w-0 p-4 sm:p-5 md:p-6' : 'p-5 md:p-6')}>
        <h3
          className={cn(
            'mb-2 font-display font-bold leading-tight text-ink',
            featured
              ? 'text-[24px] md:text-[30px] text-spruce'
              : compact
                ? 'line-clamp-2 text-[16px] sm:line-clamp-none sm:text-[17px] md:text-[18px]'
                : 'text-[17px] md:text-[18px]'
          )}
        >
          {product.title}
        </h3>

        {benefit && (
          <p
            className={cn(
              'mb-4 text-ink-mute',
              featured ? 'text-[15.5px] leading-[1.6] line-clamp-3' : 'text-[13.5px] leading-[1.55] line-clamp-2',
              compact && 'hidden sm:block'
            )}
          >
            {benefit}
          </p>
        )}

        {/* Composants */}
        <div className={cn('inline-flex items-center gap-1.5 text-[12px] text-ink-mute font-medium mb-5', compact && 'hidden sm:inline-flex')}>
          <Package className="w-3.5 h-3.5" />
          {components ? `${components} produit${components > 1 ? 's' : ''} inclus` : 'Pack complet'}
        </div>

        {/* Prix + CTA — au fond de la carte en grille ; en mode « à la une » le
            texte est centré verticalement, donc pas de mt-auto (sinon un trou
            entre « X produits inclus » et le prix). */}
        <div className={featured ? 'mt-8' : 'mt-auto'}>
          <div className={cn('flex items-baseline gap-2', compact ? 'mb-2 sm:mb-3' : 'mb-3')}>
            <span
              className={cn(
                'font-display font-extrabold text-spruce',
                featured ? 'text-[30px] md:text-[34px]' : compact ? 'text-[20px] sm:text-[22px] md:text-[24px]' : 'text-[22px] md:text-[24px]'
              )}
            >
              {formatPrice({ amount: priceAmount.toFixed(2), currencyCode: currency })}
            </span>
            {hasSavings && (
              <span className="text-[14px] text-ink-mute line-through tabular-nums">
                {formatPrice({ amount: compareAmount.toFixed(2), currencyCode: currency })}
              </span>
            )}
          </div>

          {livraisonOfferte && (
            <div className={cn('inline-flex items-center gap-1.5 bg-sage text-spruce text-[11.5px] font-semibold px-2.5 py-1 rounded-full mb-3', compact && 'hidden sm:inline-flex')}>
              <Truck className="w-3 h-3" />
              {livraisonOfferte}
            </div>
          )}

          <div
            className={cn(
              'inline-flex items-center gap-2 bg-fresh text-white font-semibold rounded-full transition-colors group-hover:bg-fresh-deep',
              compact ? 'min-h-[44px] px-4 text-[13.5px] sm:px-5 sm:text-[14px]' : 'text-[14px] px-5 py-2.5'
            )}
          >
            {coffret ? 'Voir le coffret' : 'Voir le pack'}
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </div>
      </div>
    </Link>
  )
}
