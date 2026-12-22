'use client'

import Image from '@/components/ui/Image'
import Link from 'next/link'
import type { BundleComponentDetail } from '@/lib/shopify/bundle'
import type { ShopifyImage } from '@/lib/shopify/types'
import { cn } from '@/lib/utils'
import { HAUTEUR_PHOTO } from './ProductGalleryV2'

interface BundleGalleryV2Props {
  /**
   * Detail des composants pour la variante de bundle ACTUELLEMENT
   * selectionnee. L'image utilisee est la variant-image si presente
   * (sinon featuredImage du produit). Le composant re-render quand la
   * selection change cote BuyBoxV2.
   */
  components: BundleComponentDetail[]
  title: string
  discountPct: number | null
  /**
   * Photo du produit composé (coffrets de Noël : carrée, fond blanc). Si
   * présente, elle remplace les pots empilés en tête de galerie : le client
   * voit d'abord ce qu'il reçoit, les composants suivent dans la bande.
   */
  photo?: ShopifyImage | null
  /**
   * Image principale du pack (PNG détouré, proportions réelles). Si présente,
   * elle remplace les pots empilés en tête de galerie, sur le fond végétal
   * (même règle que les cartes de pack, cf. BundleComposite).
   */
  imagePack?: ShopifyImage | null
  /** Titre de la bande des composants (« Dans ce pack » par défaut). */
  libelleComposants?: string
  /**
   * Handles des composants sans fiche sur le site (vendus seulement en
   * caisse) : nommés sans lien, sinon le lien mène à une 404.
   */
  sansFiche?: string[]
}

/**
 * Galerie des packs et coffrets (style 2027). En grand, dans l'ordre
 * (19/10/2026, Claude Gestion) : la photo du coffret, l'image du pack, sinon
 * les pots des composants. Dessous, la liste de ce qu'il y a dedans.
 */
export default function BundleGalleryV2({
  components,
  title,
  discountPct,
  photo = null,
  imagePack = null,
  libelleComposants = 'Dans ce pack',
  sansFiche = [],
}: BundleGalleryV2Props) {
  if (components.length === 0 && !photo && !imagePack) {
    // Securite : ce composant ne devrait etre rendu que si components > 0
    // (la fiche fait deja la detection). Mais on garde un fallback propre.
    return <div className={cn('bg-sage', HAUTEUR_PHOTO)} />
  }

  const remise = discountPct !== null && (
    <div className="saison-badge-citrouille saison-badge-citrouille-droite absolute left-[var(--marge-gauche)] top-4 z-30 bg-terracotta px-2.5 py-1.5 text-[14px] font-semibold leading-none text-white min-[901px]:top-6">
      -{discountPct}&nbsp;%
    </div>
  )
  const principale = photo ?? imagePack

  return (
    // max-[900px]:contents : sur téléphone, la photo et la liste des composants
    // deviennent des éléments de la grille de BuyBoxV2, qui place la liste après
    // la zone d'achat (order).
    <div className="max-[900px]:contents">
      <div className={cn('saison-toile saison-toile-droite relative overflow-hidden', photo ? 'bg-white' : 'bg-sage', HAUTEUR_PHOTO)}>
        {remise}
        {principale ? (
          /* Coffret : sa photo, sur fond blanc. Pack : son image détourée, sur
             fond gris (la pile des pots donnait des proportions fausses). C'est
             l'image LCP de la fiche. */
          <div className={cn('absolute inset-0 m-auto', photo ? 'h-full w-full' : 'h-[82%] w-[82%]')}>
            <Image
              src={principale.url}
              alt={principale.altText ?? title}
              fill
              priority
              fetchPriority="high"
              sizes="(max-width: 900px) 100vw, 58vw"
              className={cn('object-contain', !photo && '[filter:drop-shadow(0_26px_22px_rgb(var(--color-ombre)/0.15))]')}
            />
          </div>
        ) : (
          /* Pack sans image : les pots des composants, côte à côte. */
          <div className="absolute inset-x-[8%] bottom-[12%] top-[16%] flex items-end justify-center">
            {components.slice(0, 5).map(
              (c, i) =>
                c.image?.url && (
                  <div key={`${c.productHandle}-${i}-${c.variantTitle}`} className="relative h-full min-w-0 flex-1">
                    <Image
                      src={c.image.url}
                      alt={c.image.altText ?? `${c.productTitle} ${c.variantTitle}`}
                      fill
                      sizes="(max-width: 900px) 40vw, 20vw"
                      priority={i === 0}
                      className="object-contain object-bottom"
                    />
                  </div>
                )
            )}
          </div>
        )}
      </div>

      {/* ─── Composants : nom, quantité, lien vers chaque produit qui a une fiche ─── */}
      <div className="pl-[var(--marge-gauche)] pr-[var(--marge-droite)] py-[clamp(20px,3vw,40px)] max-[900px]:order-2 max-[900px]:pb-[30px] max-[900px]:pt-0">
        <h2 className="mb-3 text-[clamp(26px,2.4vw,34px)]">{libelleComposants}</h2>
        <ul className="border-b border-ligne">
          {components.map((c, i) => {
            const contenu = (
              <>
                <span className="relative h-14 w-14 shrink-0 bg-sage">
                  {c.image?.url && <Image src={c.image.url} alt="" fill sizes="56px" className="object-contain p-1" />}
                </span>
                <span className="font-[650] leading-snug">
                  {c.productTitle}
                  {c.quantity > 1 && <span className="font-normal text-ink-mute"> x {c.quantity}</span>}
                </span>
              </>
            )
            return (
              <li key={`${c.productHandle}-${i}`} className="border-t border-ligne">
                {sansFiche.includes(c.productHandle) ? (
                  <div className="flex items-center gap-4 py-2">{contenu}</div>
                ) : (
                  <Link
                    href={`/products/${c.productHandle}`}
                    className="flex items-center gap-4 py-2 underline-offset-[3px] hover:underline"
                  >
                    {contenu}
                  </Link>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
