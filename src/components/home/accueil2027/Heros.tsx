import { diaposEnStock, diaposVisibles, H1_ACCUEIL } from '@/content/heros-accueil'
import { resumeFetesActif } from '@/lib/fermetures'
import { varianteLocale } from '@/lib/images'
import type { ShopifyProduct } from '@/lib/shopify/types'
import { frenchSpacing } from '@/lib/typo'
import HerosCarrousel, { type DiapoRendue } from './HerosCarrousel'

/**
 * Haut de l'accueil : jusqu'à six images qui défilent (modèle validé le
 * 22/12/2026), contenu dans content/heros-accueil.
 *
 * - Tout le texte est dans le HTML ; sans JavaScript, la première image reste.
 * - Elle seule est préchargée, chaque cadrage pour sa largeur : c'est l'élément
 *   LCP. Les suivantes sont demandées une par une, après l'affichage.
 */

// L'image (3840 × 1200) remplit un bloc de min(80svh, 780px) de haut : elle est
// rendue à 3,2 fois cette hauteur, souvent plus large que l'écran. Avec « 100vw »,
// le navigateur prendrait un fichier trop petit, donc flou. `vh` et non `svh` :
// un `sizes` au contenu inconnu d'un navigateur est ignoré en entier.
const SIZES = 'max(100vw, min(256vh, 2496px))'

export default function Heros({ catalogue }: { catalogue: ShopifyProduct[] }) {
  const maintenant = new Date()
  const fetes = resumeFetesActif(maintenant)
  const diapos: DiapoRendue[] = diaposEnStock(diaposVisibles(maintenant), catalogue).map((d, i) => ({
    cle: d.cle,
    alt: d.alt,
    titre: d.titre,
    h1: i === 0 ? H1_ACCUEIL : undefined,
    texte: frenchSpacing(d.texte),
    fetes: d.fetes ? fetes : null,
    boutons: d.boutons,
    image: {
      large: d.large,
      srcSet: [1440, 1920, 2560, 3840].map((l) => `${varianteLocale(d.large, l) ?? d.large} ${l}w`).join(', '),
      sizes: SIZES,
      telephone: d.telephone,
    },
  }))
  const premiere = diapos[0]?.image
  if (!premiere) return null
  return (
    <>
      <link
        rel="preload"
        as="image"
        href={premiere.telephone}
        media="(max-width: 760px)"
        type="image/webp"
        fetchPriority="high"
      />
      <link
        rel="preload"
        as="image"
        href={premiere.large}
        imageSrcSet={premiere.srcSet}
        imageSizes={premiere.sizes}
        media="(min-width: 761px)"
        type="image/webp"
        fetchPriority="high"
      />
      <HerosCarrousel diapos={diapos} />
    </>
  )
}
