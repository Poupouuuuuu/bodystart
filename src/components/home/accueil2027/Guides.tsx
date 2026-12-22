import Link from 'next/link'
import { BLOG_ARTICLES } from '@/content/blog'

/**
 * Absent de la maquette, gardé pour le référencement : liens directs vers les
 * guides qui ont de la demande dans la Search Console (choix de Gestion,
 * 10/10/2026). Un slug absent du registre est ignoré.
 */
const GUIDES = [
  'quelle-whey-choisir-debutant',
  'whey-ou-isolate-quelle-difference',
  'creatine-avant-ou-apres-seance',
  'creatine-pour-les-femmes',
  'complements-apres-40-ans',
  'magnesium-bienfaits-quelle-forme-choisir',
]

export default function Guides() {
  const articles = GUIDES.flatMap((slug) => BLOG_ARTICLES.find((a) => a.slug === slug) ?? [])
  if (articles.length === 0) return null
  return (
    <section aria-labelledby="titre-guides" className="pleine-largeur py-[clamp(44px,5vw,76px)]">
      <div className="mb-[22px] flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h2 id="titre-guides" className="text-[clamp(30px,3.6vw,46px)]">
          Les guides
        </h2>
        <Link href="/blog" className="inline-flex min-h-[44px] items-center font-medium underline underline-offset-[3px]">
          Tous les guides
        </Link>
      </div>
      <ul className="grid gap-x-[clamp(24px,4vw,64px)] md:grid-cols-2 min-[1061px]:grid-cols-3">
        {articles.map((a) => (
          <li key={a.slug} className="border-t border-ligne">
            <Link
              href={`/blog/${a.slug}`}
              className="flex min-h-[60px] items-center py-3.5 text-[17px] font-semibold leading-snug underline-offset-[3px] hover:underline"
            >
              {/* Jamais de « ? » ou de « : » seul en début de ligne. */}
              {a.title.replace(/ ([?!:;])/g, '\u00a0$1')}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
