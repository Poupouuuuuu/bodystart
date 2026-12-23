import Link from 'next/link'
import { frenchSpacing } from '@/lib/typo'

export interface GuideFiche {
  slug: string
  title: string
  excerpt: string
}

/**
 * Question sur le produit et 1 ou 2 guides du rayon (SEO 2, maillage fiche →
 * guide). Choix par étiquette dans lib/rayon-fiche ; aucun guide pour les
 * accessoires, les packs et les coffrets. Lien vers la page de la marque, si
 * elle en a une (content/marques). Aucune promesse sur le produit.
 */
export default function GuidesFicheV2({ guides, marque = null }: { guides: GuideFiche[]; marque?: { nom: string; href: string } | null }) {
  const lien = 'underline underline-offset-[3px]'
  return (
    <section
      aria-labelledby="titre-question"
      className="pleine-largeur grid gap-x-[60px] gap-y-6 pt-[clamp(44px,5vw,76px)] min-[761px]:grid-cols-[5fr_7fr]"
    >
      <div>
        <h2 id="titre-question" className="text-section">
          Une question&nbsp;?
        </h2>
        <p className="mt-3.5 max-w-[40ch] text-ink-mute">
          Passe nous voir{' '}
          <Link href="/stores" className={lien}>
            à Coignières
          </Link>{' '}
          ou fais le point en une minute avec{' '}
          <Link href="/conseil" className={lien}>
            notre guide
          </Link>
          .
        </p>
        {marque && (
          <Link href={marque.href} className={`mt-2 inline-flex min-h-[44px] items-center font-semibold ${lien}`}>
            Tous les produits {marque.nom}
          </Link>
        )}
      </div>
      {guides.length > 0 && (
        <ul className="self-start border-b border-ligne">
          {guides.map((g) => (
            <li key={g.slug} className="border-t border-ligne">
              <Link href={`/blog/${g.slug}`} className="group block py-4">
                <span className="text-[17px] font-[650] leading-snug underline-offset-[3px] group-hover:underline">
                  {frenchSpacing(g.title)}
                </span>
                <span className="mt-1 line-clamp-2 text-[15px] text-ink-mute">{frenchSpacing(g.excerpt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
