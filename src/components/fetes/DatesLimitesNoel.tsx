import { CalendarClock } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { DateLimite } from '@/lib/fermetures'

// Dates limites de Noël (lib/fermetures, 08/12/2026) : /livraison, /stores et
// tiroir du panier. Sans état ni effet : rendu serveur sur les pages, rendu
// navigateur dans le tiroir (monté à la demande, sans hydratation). Les lignes
// passées sont déjà retirées par datesLimitesActives ; rien à afficher = rien.

const NBSP = ' '

export default function DatesLimitesNoel({
  lignes,
  envoi = null,
  compact = false,
  id,
  className,
}: {
  lignes: DateLimite[]
  envoi?: string | null
  compact?: boolean
  id?: string
  className?: string
}) {
  if (lignes.length === 0 && !envoi) return null
  return (
    <div
      id={id}
      className={cn(
        'bg-sage text-spruce',
        compact ? 'rounded-xl px-4 py-3' : 'rounded-[20px] p-6 md:p-8',
        id && 'scroll-mt-28',
        className
      )}
    >
      {lignes.length > 0 && (
        <>
          <p
            className={cn(
              'flex items-center gap-2',
              compact ? 'text-[12px] font-semibold' : 'font-display text-[20px] font-extrabold tracking-tight md:text-[22px]'
            )}
          >
            <CalendarClock className={compact ? 'h-3.5 w-3.5 flex-shrink-0' : 'h-5 w-5 flex-shrink-0'} aria-hidden="true" />
            Pour l&apos;avoir avant Noël
          </p>
          <ul className={compact ? 'mt-1.5 space-y-0.5 text-[12px] text-ink' : 'mt-4 space-y-2 text-[15px] text-ink'}>
            {lignes.map((l) => (
              <li key={l.mode}>
                <span className="font-semibold text-spruce">{l.mode}</span>
                {NBSP}: {l.quand}
              </li>
            ))}
          </ul>
        </>
      )}
      {envoi && (
        <p className={cn('text-ink-mute', compact ? 'mt-1.5 text-[11.5px]' : lignes.length ? 'mt-4 text-[14px]' : 'text-[15px]')}>
          {envoi}
        </p>
      )}
    </div>
  )
}
