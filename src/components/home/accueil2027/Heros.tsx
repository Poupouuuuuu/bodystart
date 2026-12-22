import { Fragment } from 'react'
import Link from 'next/link'
import { HEROS } from '@/content/heros-accueil'
import { varianteLocale } from '@/lib/images'
import { cn } from '@/lib/utils'

const { large: LARGE, telephone: TELEPHONE } = HEROS
const MEDIA_TELEPHONE = '(max-width: 760px)'
const MEDIA_LARGE = '(min-width: 761px)'
const SRCSET = [1080, 1440, 1920].map((l) => `${varianteLocale(LARGE, l) ?? LARGE} ${l}w`).join(', ')

/**
 * Haut de l'accueil (maquette validée le 22/12/2026) : photo du pot, décor
 * composé autour, titre et deux boutons. Contenu dans content/heros-accueil.
 *
 * - Deux cadrages, l'un ou l'autre téléchargé (<picture>, ce que
 *   components/ui/Image ne sait pas faire). C'est l'élément LCP : préchargé en
 *   priorité haute, chaque cadrage pour sa largeur.
 * - Le H1 garde mot pour mot la requête visée, en petit sous le titre.
 * - Hauteur en svh : elle ne bouge pas quand la barre du navigateur se replie.
 */
export default function Heros() {
  return (
    <section className="relative isolate flex min-h-[min(80vh,780px)] items-end overflow-hidden bg-[#0a0a0a] text-white supports-[height:1svh]:min-h-[min(80svh,780px)]">
      <link rel="preload" as="image" href={TELEPHONE} media={MEDIA_TELEPHONE} type="image/webp" fetchPriority="high" />
      <link
        rel="preload"
        as="image"
        href={LARGE}
        imageSrcSet={SRCSET}
        imageSizes="100vw"
        media={MEDIA_LARGE}
        type="image/webp"
        fetchPriority="high"
      />
      <picture>
        <source media={MEDIA_TELEPHONE} srcSet={TELEPHONE} width={810} height={1080} />
        {/* eslint-disable-next-line @next/next/no-img-element -- deux cadrages selon la largeur, variantes fixes (lib/images-locales) */}
        <img
          src={LARGE}
          srcSet={SRCSET}
          sizes="100vw"
          width={1920}
          height={1000}
          alt={HEROS.alt}
          fetchPriority="high"
          className="absolute inset-0 -z-10 h-full w-full object-cover object-[50%_0] min-[761px]:object-[50%_45%]"
        />
      </picture>
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,#0a0a0a00_30%,#0a0a0ad9_100%)]" />

      <div className="pleine-largeur w-full pb-[clamp(28px,4vw,56px)] pt-24">
        <h1 className="text-[clamp(54px,9.2vw,138px)] leading-[0.86] min-[761px]:text-[clamp(54px,8vw,120px)] min-[761px]:leading-[0.97]">
          {HEROS.titre.map((ligne, i) => (
            <Fragment key={ligne}>
              {i > 0 && <br className={cn(i < HEROS.titre.length - 1 && 'hidden min-[761px]:inline')} />}
              {ligne}{' '}
            </Fragment>
          ))}
          <span className="mt-4 block max-w-[52ch] font-sans text-[clamp(16px,1.35vw,19px)] font-normal normal-case leading-[1.45] tracking-normal [font-stretch:100%]">
            Compléments alimentaires et nutrition sportive à Coignières.
          </span>
        </h1>
        <p className="mb-[22px] text-[clamp(16px,1.35vw,19px)] leading-[1.45]">{HEROS.phrase}</p>
        <div className="flex flex-wrap gap-2.5">
          <Link href={HEROS.bouton.href} className="bouton bouton-blanc">
            {HEROS.bouton.label}
          </Link>
          <Link href="/conseil" className="bouton bouton-contour">
            Aide-moi à choisir
          </Link>
        </div>
      </div>
    </section>
  )
}
