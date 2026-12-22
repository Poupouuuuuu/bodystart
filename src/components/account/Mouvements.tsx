import type { LoyaltyMeState } from '@/hooks/useLoyaltyMe'
import { mouvement } from '@/lib/compte'
import { formatPrice } from '@/lib/utils'

type Ligne = Extract<LoyaltyMeState, { kind: 'enrolled' }>['recentTransactions'][number]

const jour = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })

/** Les 20 derniers mouvements de la cagnotte, avec leur sens. */
export default function Mouvements({ lignes }: { lignes: Ligne[] }) {
  if (lignes.length === 0) {
    return (
      <p className="border-t border-ligne pt-6">Rien pour l&apos;instant. Chaque gain et chaque utilisation s&apos;afficheront ici.</p>
    )
  }
  return (
    <ul className="border-t border-ligne">
      {lignes.map((l) => {
        const m = mouvement(l)
        return (
          <li key={l.id} className="flex justify-between gap-4 border-b border-ligne py-3.5 last:border-b-0">
            <span>
              {m.label}
              <span className="block text-[14px] text-ink-mute">{jour(l.createdAt)}</span>
            </span>
            <b className="whitespace-nowrap font-[650] tabular-nums">
              {m.cents < 0 ? '−' : '+'}&nbsp;{formatPrice({ amount: (Math.abs(m.cents) / 100).toFixed(2), currencyCode: 'EUR' })}
            </b>
          </li>
        )
      })}
    </ul>
  )
}
