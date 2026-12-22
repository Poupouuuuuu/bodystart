import Link from 'next/link'
import type { LigneComparatif } from '@/lib/comparatif'
import { frenchSpacing } from '@/lib/typo'
import { cn } from '@/lib/utils'

const CASE = 'whitespace-nowrap py-3.5 pl-3 text-right align-top tabular-nums min-[761px]:pl-6'

/**
 * Une ligne par produit et par format en stock (lib/comparatif). Sur téléphone,
 * le format et la dose passent sous le nom : quatre colonnes tiennent à 320 px.
 */
export default function TableauComparatif({
  lignes,
  titre,
  base,
  energie = false,
  notes,
}: {
  lignes: LigneComparatif[]
  titre: string
  base: 'dose' | '30g'
  /** Colonne « Prix pour 1 000 kcal ». Sur téléphone, elle prend la place des protéines. */
  energie?: boolean
  notes: string[]
}) {
  const pour30 = base === '30g'
  return (
    <section aria-labelledby="comparer" className="pleine-largeur pt-[clamp(52px,6vw,90px)]">
      <h2 id="comparer" className="text-[clamp(30px,3.6vw,46px)]">
        {titre}
      </h2>
      <table className="mt-5 w-full max-w-[1080px] border-collapse text-[15px] leading-snug min-[761px]:text-[16px]">
        <thead>
          <tr className="border-b-2 border-ink text-[13.5px] text-ink-mute min-[761px]:text-[15px]">
            <th scope="col" className="py-2.5 text-left font-medium">
              Produit
            </th>
            {!pour30 && (
              <th scope="col" className="py-2.5 pl-6 text-right font-medium max-[760px]:hidden">
                Dose
              </th>
            )}
            <th scope="col" className={cn('py-2.5 pl-3 text-right font-medium min-[761px]:pl-6', energie && 'max-[760px]:hidden')}>
              Protéines
            </th>
            {!pour30 && (
              <th scope="col" className="py-2.5 pl-3 text-right font-medium min-[761px]:pl-6">
                Calories
              </th>
            )}
            <th scope="col" className="py-2.5 pl-3 text-right font-medium min-[761px]:pl-6">
              {pour30 ? 'Prix pour 30\u00a0g' : 'Prix par dose'}
            </th>
            {energie && (
              <th scope="col" className="py-2.5 pl-3 text-right font-medium min-[761px]:pl-6">
                Prix pour 1&nbsp;000&nbsp;kcal
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.cle} className="border-b border-ligne">
              <th scope="row" className="text-left align-top font-normal">
                <Link href={l.href} className="group block min-h-[44px] py-3.5">
                  <span className="font-[650] underline-offset-[3px] group-hover:underline">{l.nom}</span>
                  <span className="block text-[14px] text-ink-mute">
                    {l.format}
                    {!pour30 && <span className="min-[761px]:hidden">, dose de {l.dose}</span>}
                    {l.mention && <span>, {frenchSpacing(l.mention)}</span>}
                  </span>
                </Link>
              </th>
              {!pour30 && <td className={`${CASE} max-[760px]:hidden`}>{l.dose}</td>}
              <td className={cn(CASE, energie && 'max-[760px]:hidden')}>{l.proteines}</td>
              {!pour30 && <td className={CASE}>{l.kcal}</td>}
              <td className={cn(CASE, !energie && 'font-[650]')}>{l.prix}</td>
              {energie && <td className={`${CASE} font-[650]`}>{l.prixEnergie}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 max-w-[72ch] space-y-1.5 text-[15px] text-ink-mute">
        {notes.map((n) => (
          <p key={n} className="text-ink">
            {frenchSpacing(n)}
          </p>
        ))}
        <p>
          Formats en stock, prix du jour. Valeurs de l&apos;étiquette, qui changent un peu d&apos;un parfum à l&apos;autre.
        </p>
      </div>
    </section>
  )
}
