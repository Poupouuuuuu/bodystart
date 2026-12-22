import Link from 'next/link'
import { frenchSpacing } from '@/lib/typo'

interface Etape {
  label: string
  href?: string
}

/**
 * Haut d'une liste : fil d'Ariane et grand titre. Un H1 en deux temps
 * (« Créatine monohydrate : pure ou aromatisée ») s'écrit en grand puis en
 * petit ; son texte reste le même, deux-points compris.
 */
export default function TeteListe({ fil, titre }: { fil: Etape[]; titre: string }) {
  const DEUX_POINTS = '\u00a0: '
  const [grand, ...reste] = frenchSpacing(titre).split(DEUX_POINTS)
  const suite = reste.join(DEUX_POINTS)
  const lien = 'inline-flex min-h-[44px] items-center underline-offset-[3px] hover:underline'
  return (
    <header className="pleine-largeur pt-[clamp(8px,1.6vw,24px)]">
      <nav aria-label="Fil d'Ariane">
        <ol className="flex flex-wrap items-center gap-x-2 text-[14.5px] text-ink-mute">
          {fil.map((e, i) => (
            <li key={e.label} className="flex items-center gap-x-2">
              {i > 0 && <span aria-hidden="true">/</span>}
              {e.href ? (
                <Link href={e.href} className={lien}>
                  {e.label}
                </Link>
              ) : (
                <span aria-current="page">{e.label}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <h1 className="text-[clamp(38px,6.6vw,96px)] !leading-[0.9]">
        {grand}
        {suite && (
          <>
            <span className="sr-only">{DEUX_POINTS}</span>
            <span className="mt-2.5 block text-balance font-sans text-[clamp(16px,1.5vw,21px)] font-medium normal-case leading-snug tracking-normal text-ink-mute [font-stretch:100%] first-letter:uppercase">
              {suite}
            </span>
          </>
        )}
      </h1>
    </header>
  )
}
