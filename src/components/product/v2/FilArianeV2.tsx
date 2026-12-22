import Link from 'next/link'
import type { Rayon } from '@/lib/rayon-fiche'

/**
 * Fil d'Ariane de la fiche : Accueil / Rayon / Marque, juste au-dessus du titre,
 * qui est la page en cours (SEO 2 : même rayon que le BreadcrumbList du
 * JSON-LD). `fin` : marque, ou lien « Coffrets de Noël » pendant leur période.
 */
export default function FilArianeV2({ rayon, fin }: { rayon: Rayon; fin?: { label: string; href?: string } | null }) {
  const lien = 'inline-flex min-h-[44px] items-center underline-offset-[3px] hover:underline'
  return (
    <nav aria-label="Fil d'Ariane">
      <ol className="flex flex-wrap items-center gap-x-2 text-[14.5px] text-ink-mute">
        <li>
          <Link href="/" className={lien}>
            Accueil
          </Link>
        </li>
        <li className="flex items-center gap-x-2">
          <span aria-hidden="true">/</span>
          <Link href={rayon.href} className={lien}>
            {rayon.label}
          </Link>
        </li>
        {fin && (
          <li className="flex items-center gap-x-2">
            <span aria-hidden="true">/</span>
            {fin.href ? (
              <Link href={fin.href} className={lien}>
                {fin.label}
              </Link>
            ) : (
              fin.label
            )}
          </li>
        )}
      </ol>
    </nav>
  )
}
