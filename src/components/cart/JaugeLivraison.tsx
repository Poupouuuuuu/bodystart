'use client'

import { formatPrice } from '@/lib/utils'
import { paliersLivraison, phraseLivraison, SEUIL_DOMICILE } from '@/lib/livraison-panier'

const euros = (n: number) => formatPrice({ amount: n.toFixed(2), currencyCode: 'EUR' })

/**
 * Barre à deux paliers en haut du panier : point relais offert, puis domicile
 * offert. Les cadeaux n'y sont plus (25/12/2026) : ce sont des lignes du panier.
 */
export default function JaugeLivraison({ base }: { base: number }) {
  const { avant, reste, apres } = phraseLivraison(base)
  const paliers = paliersLivraison(base)
  return (
    <div className="flex-shrink-0 border-b border-ligne pb-4 text-[14.5px] leading-snug">
      <p aria-live="polite">
        {avant}
        {reste !== null && <b className="font-[650]">{euros(reste)}</b>}
        {apres}
      </p>
      <div
        className="mt-2 h-[5px] overflow-hidden rounded-rond bg-sage"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={SEUIL_DOMICILE}
        aria-valuenow={Math.min(SEUIL_DOMICILE, Math.round(base))}
        aria-label="Progression vers la livraison offerte"
      >
        <div className="h-full rounded-rond bg-achat transition-[width] duration-[400ms]" style={{ width: `${Math.min(100, (base / SEUIL_DOMICILE) * 100)}%` }} />
      </div>
      <ul
        className="mt-2 grid text-right text-[13px] leading-tight text-ink-mute"
        style={{ gridTemplateColumns: paliers.map((p, i) => `minmax(min-content, ${p.palier.montant - (paliers[i - 1]?.palier.montant ?? 0)}fr)`).join(' ') }}
      >
        {paliers.map(({ palier, atteint }) => (
          <li key={palier.montant} className="pl-1">
            <span className="block whitespace-nowrap font-semibold text-ink">
              {atteint && (
                <>
                  <span aria-hidden="true" className="text-achat">✓ </span>
                  <span className="sr-only">Atteint : </span>
                </>
              )}
              {palier.libelle}
            </span>
            {euros(palier.montant).replace(',00', '')}
          </li>
        ))}
      </ul>
    </div>
  )
}
