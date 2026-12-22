import Link from 'next/link'
import { frenchSpacing } from '@/lib/typo'

/** Liens d'un rayon (produits, guides) : une ligne par lien, flèche à droite. Rien si la liste est vide. */
export default function ListeLiens({
  titre,
  texte,
  liens,
}: {
  titre: string
  texte?: string
  liens: { href: string; label: string; suite?: string }[]
}) {
  if (liens.length === 0) return null
  return (
    <div className="mt-8">
      <h3 className="font-sans text-[17px] font-[650]">{titre}</h3>
      {texte && <p className="mt-1 max-w-[66ch] text-ink-mute">{frenchSpacing(texte)}</p>}
      <ul className="mt-3 border-t border-ligne">
        {liens.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="flex justify-between gap-4 border-b border-ligne py-[15px] font-semibold underline-offset-[3px] hover:underline"
            >
              <span>
                {frenchSpacing(l.label)}
                {l.suite && <span className="font-normal text-ink-mute">{frenchSpacing(` : ${l.suite}`)}</span>}
              </span>
              <span aria-hidden="true" className="font-normal">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
