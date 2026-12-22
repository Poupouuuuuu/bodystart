import { GOOGLE_REVIEW_URL, GOOGLE_LISTING_URL } from '@/lib/store-info'
import { getGoogleRating, formatRating } from '@/lib/shopify/google-rating'

/**
 * Avis : la note RÉELLE de la boutique sur Google, lue dans les métachamps
 * Shopify (mis à jour chaque lundi), avec le lien pour tout lire à la source.
 * Aucun avis recopié (décision Adam, 23/05/2026).
 */
export default async function ReviewsV2() {
  const rating = await getGoogleRating()
  return (
    <section
      id="avis"
      aria-labelledby="titre-avis"
      className="pleine-largeur grid scroll-mt-24 gap-x-[60px] gap-y-6 pt-[clamp(44px,5vw,76px)] min-[761px]:grid-cols-[5fr_7fr]"
    >
      <h2 id="titre-avis" className="text-[clamp(30px,3.6vw,46px)]">
        {formatRating(rating)}/5 sur Google
      </h2>
      <div>
        <p className="max-w-[62ch]">
          C&apos;est la note de la boutique, sur {rating.count} avis. On n&apos;affiche que de vrais avis Google. Tu peux
          tous les lire sur notre fiche, et si tu as commandé chez nous, ajouter le tien&nbsp;: c&apos;est ce qui aide les
          suivants à choisir.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
          <a href={GOOGLE_LISTING_URL} target="_blank" rel="noopener noreferrer" className="bouton">
            Lire les avis sur Google
          </a>
          <a
            href={GOOGLE_REVIEW_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center font-medium underline underline-offset-[3px]"
          >
            Laisser un avis
          </a>
        </div>
      </div>
    </section>
  )
}
