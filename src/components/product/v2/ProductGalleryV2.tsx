'use client'

import { useEffect, useRef, useState } from 'react'
import Image from '@/components/ui/Image'
import { cn } from '@/lib/utils'
import type { ShopifyImage } from '@/lib/shopify/types'
import { X, ZoomIn } from 'lucide-react'
import { altImage } from '@/lib/alt-produit'

/**
 * Hauteur de la photo, partagée avec BundleGalleryV2 (maquette 2027) : pleine
 * colonne sur ordinateur, grande photo sur téléphone. Là, le bouton d'achat est
 * plus bas : la barre fixe donne le prix et l'achat dès le premier écran.
 */
export const HAUTEUR_PHOTO = 'h-[min(106vw,560px)] min-[901px]:h-[min(calc(100dvh-70px),800px)] min-[901px]:min-h-[520px]'

interface ProductGalleryV2Props {
  images: ShopifyImage[]
  title: string
  /** Texte alternatif des images sans texte saisi dans Shopify (lib/alt-produit). */
  alt?: string
  discountPct: number | null
  selectedIndex?: number
  /** Index de l'image affichée au chargement : c'est elle qui est préchargée (LCP). */
  priorityIndex?: number
  onImageChange?: (index: number) => void
  /** Photo montrée au survol d'un format, sans changer la photo choisie. */
  apercuIndex?: number | null
  /** « Photo du format 810 g », « Photo d'un autre parfum ». */
  mention?: string | null
}

/** Galerie de la fiche : grande photo sur fond gris, vignettes posées dessus (style 2027). */
export default function ProductGalleryV2({
  images,
  title,
  alt = title,
  discountPct,
  selectedIndex: controlledIndex,
  priorityIndex = 0,
  onImageChange,
  apercuIndex = null,
  mention = null,
}: ProductGalleryV2Props) {
  const [internalIndex, setInternalIndex] = useState(0)
  const [isLightboxOpen, setIsLightboxOpen] = useState(false)
  // Zoom lightbox : l'image « plein écran » restait à ~la taille de l'écran —
  // impossible de lire une étiquette de composition sur téléphone. Un tap sur
  // l'image bascule à 250 % avec déplacement au doigt (scroll natif).
  const [isZoomed, setIsZoomed] = useState(false)

  const selectedIndex = controlledIndex ?? internalIndex
  const shownIndex = apercuIndex ?? selectedIndex
  const currentImage = images[shownIndex] ?? null

  const handleSelect = (i: number) => {
    setInternalIndex(i)
    onImageChange?.(i)
  }

  // Swipe horizontal sur l'image principale (geste n°1 d'une galerie mobile).
  // Seuils : ≥48 px ET nettement plus horizontal que vertical — un tap ou un
  // scroll de page ne déclenchent rien ; le navigateur supprime de lui-même le
  // click après un vrai swipe, donc pas de conflit avec l'ouverture lightbox.
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const onTouchStart = (e: React.TouchEvent) => {
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current
    touchStart.current = null
    if (!start || images.length < 2) return
    const dx = e.changedTouches[0].clientX - start.x
    const dy = e.changedTouches[0].clientY - start.y
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    const next = (selectedIndex + (dx < 0 ? 1 : -1) + images.length) % images.length
    handleSelect(next)
  }

  // Retour à l'échelle 1 quand on ferme ou change d'image.
  useEffect(() => {
    setIsZoomed(false)
  }, [isLightboxOpen, selectedIndex])

  // Verrou scroll lightbox — dans un useEffect (l'ancien code mutait le DOM
  // PENDANT le render, anti-pattern React qui combattait aussi le verrou du
  // CartDrawer via son 'unset' à chaque re-render) et sur <html> ET <body>
  // (c'est <html> qui scrolle en mode standards, body seul ne suffisait pas).
  const closeLightboxBtnRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!isLightboxOpen) return
    const html = document.documentElement
    const body = document.body
    const prevHtml = html.style.overflow
    const prevBody = body.style.overflow
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    // Focus initial + fermeture Escape (la lightbox était inaccessible clavier).
    closeLightboxBtnRef.current?.focus()
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setIsLightboxOpen(false)
      // Trap trivial : le bouton Fermer est le SEUL focusable de la lightbox —
      // Tab ne doit pas partir parcourir la page derrière l'overlay.
      if (e.key === 'Tab') {
        e.preventDefault()
        closeLightboxBtnRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      html.style.overflow = prevHtml
      body.style.overflow = prevBody
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [isLightboxOpen])

  return (
    <>
      {/* saison-toile, saison-badge-citrouille : déco du thème pendant une
          période décorée (components/saison/halloween/styles.ts). */}
      <div className={cn('saison-toile relative overflow-hidden bg-sage', HAUTEUR_PHOTO)}>
        {mention && (
          <p className="absolute left-[var(--marge-gauche)] top-4 z-10 text-[13.5px] text-ink-mute min-[901px]:top-6">{mention}</p>
        )}
        {discountPct && (
          <span className="saison-badge-citrouille saison-badge-citrouille-droite absolute right-4 top-4 z-10 bg-terracotta px-2.5 py-1.5 text-[14px] font-semibold leading-none text-white min-[901px]:right-6 min-[901px]:top-6">
            -{discountPct}&nbsp;%
          </span>
        )}

        {currentImage ? (
          // <button> (était un div onClick) : le zoom était inatteignable au
          // clavier, important pour lire une étiquette de composition.
          <button
            type="button"
            aria-label="Agrandir la photo"
            className="absolute inset-0 cursor-zoom-in focus-visible:-outline-offset-4"
            onClick={() => setIsLightboxOpen(true)}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            <span className={cn('absolute left-[14%] top-[11%] w-[72%]', images.length > 1 ? 'h-[68%] min-[901px]:h-[72%]' : 'h-[78%]')}>
              <Image
                key={currentImage.url}
                src={currentImage.url}
                alt={altImage(currentImage, alt)}
                fill
                className="object-contain [filter:drop-shadow(0_26px_22px_rgb(var(--color-ombre)/0.15))]"
                priority={shownIndex === priorityIndex}
                // `priority` précharge sans priorité réseau haute (Next 15) :
                // l'image produit est le LCP de la fiche, elle passe devant.
                fetchPriority={shownIndex === priorityIndex ? 'high' : undefined}
                sizes="(max-width: 900px) 72vw, 42vw"
              />
            </span>
            <span aria-hidden="true" className="absolute bottom-4 right-[var(--marge-droite)] grid h-11 w-11 place-items-center bg-white text-ink">
              <ZoomIn className="h-5 w-5" />
            </span>
          </button>
        ) : (
          <span className="mot-marque absolute inset-0 grid place-items-center text-[26px] text-ink/25">BODYSTART</span>
        )}

        {images.length > 1 && (
          <div className="absolute bottom-4 left-[var(--marge-gauche)] z-10 flex max-w-[calc(100%-var(--marge-gauche)-var(--marge-droite)-56px)] gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {images.map((img, i) => (
              <button
                key={img.url}
                type="button"
                onClick={() => handleSelect(i)}
                aria-pressed={selectedIndex === i}
                aria-label={`Photo ${i + 1} sur ${images.length}`}
                className={cn(
                  'relative h-[58px] w-[48px] shrink-0 border-[1.5px] bg-white transition-colors focus-visible:-outline-offset-4 sm:h-20 sm:w-[66px]',
                  selectedIndex === i ? 'border-ink' : 'border-transparent hover:border-ligne'
                )}
              >
                <Image src={img.url} alt="" fill className="object-contain p-1.5" sizes="66px" loading="lazy" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* LIGHTBOX */}
      {isLightboxOpen && currentImage && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-ink/90 backdrop-blur-md animate-fade-in"
          onClick={() => setIsLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`${title}, vue plein écran`}
        >
          <button
            ref={closeLightboxBtnRef}
            onClick={(e) => {
              e.stopPropagation()
              setIsLightboxOpen(false)
            }}
            className="absolute top-6 right-6 lg:top-10 lg:right-10 bg-white/20 hover:bg-white text-white hover:text-ink p-3 rounded-full transition-colors z-[10000]"
            aria-label="Fermer la vue plein écran"
          >
            <X className="w-6 h-6" />
          </button>

          {isZoomed ? (
            /* Zoom 250 % : conteneur scrollable (pan au doigt/molette), un tap
               sur l'image revient à l'échelle normale. */
            <div
              className="w-full h-[88vh] max-w-5xl overflow-auto overscroll-contain cursor-zoom-out"
              onClick={(e) => {
                e.stopPropagation()
                setIsZoomed(false)
              }}
            >
              <div className="relative w-[250%] h-[250%]">
                <Image
                  src={currentImage.url}
                  alt={altImage(currentImage, alt)}
                  fill
                  className="object-contain"
                  sizes="250vw"
                />
              </div>
            </div>
          ) : (
            <div
              className="relative w-full h-[80vh] max-w-5xl px-4 lg:px-0 cursor-zoom-in"
              onClick={(e) => {
                e.stopPropagation()
                setIsZoomed(true)
              }}
            >
              <Image
                src={currentImage.url}
                alt={altImage(currentImage, alt)}
                fill
                className="object-contain"
                sizes="100vw"
              />
              <p className="absolute bottom-4 inset-x-0 text-center text-white/70 text-[12px] font-medium pointer-events-none">
                Touche l&apos;image pour zoomer
              </p>
            </div>
          )}
        </div>
      )}
    </>
  )
}
