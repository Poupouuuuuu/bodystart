import Link from 'next/link'
import { nomCarte } from '@/lib/nom-carte'
import { Package } from 'lucide-react'
import Image from '@/components/ui/Image'
import { formatPrice } from '@/lib/utils'

export interface ArticleAjout {
  handle: string
  title: string
  image: string | null
  price: string
  currency: string
}

/**
 * « Tu peux ajouter » : deux articles en stock, sans choix à faire (une seule
 * déclinaison), choisis par lib/panier-affichage. `mentions` : ce que l'article
 * fait atteindre, par handle (« avec la livraison offerte », lib/paliers/suggestion).
 */
export default function AjoutsPanier<T extends ArticleAjout>({
  articles,
  mentions,
  enAjout,
  onAjouter,
  onOuvrirFiche,
}: {
  articles: T[]
  mentions: Readonly<Record<string, string>>
  enAjout: string | null
  onAjouter: (article: T) => void
  onOuvrirFiche: () => void
}) {
  if (articles.length === 0) return null
  return (
    <section aria-labelledby="panier-ajouts" className="pb-1.5 pt-[18px]">
      <h3 id="panier-ajouts" className="mb-2.5 font-sans text-[15px] font-[650]">
        Tu peux ajouter
      </h3>
      <ul className="space-y-2">
        {articles.map((a) => (
          <li key={a.handle} className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 text-[15px] leading-tight">
            <Link
              href={`/products/${a.handle}`}
              onClick={onOuvrirFiche}
              tabIndex={-1}
              aria-hidden="true"
              className="relative grid h-[60px] place-items-center overflow-hidden rounded-bouton bg-sage"
            >
              {a.image ? <Image src={a.image} alt="" fill className="object-contain p-1.5" sizes="52px" /> : <Package className="h-5 w-5 text-ink/25" />}
            </Link>
            <div className="min-w-0">
              <Link href={`/products/${a.handle}`} onClick={onOuvrirFiche} className="line-clamp-2 underline-offset-[3px] hover:underline">
                {nomCarte(a.title)}
              </Link>
              <p className="mt-0.5 text-[14px] text-ink-mute">
                {formatPrice({ amount: a.price, currencyCode: a.currency })}
                {mentions[a.handle] && `, ${mentions[a.handle]}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onAjouter(a)}
              disabled={enAjout !== null}
              aria-label={`Ajouter ${a.title} au panier`}
              className="min-h-[44px] rounded-bouton border border-ink px-3.5 text-[14.5px] font-semibold transition-colors disabled:opacity-50 [@media(hover:hover)]:hover:border-achat [@media(hover:hover)]:hover:bg-achat [@media(hover:hover)]:hover:text-white"
            >
              {enAjout === a.handle ? 'Ajout…' : 'Ajouter'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
