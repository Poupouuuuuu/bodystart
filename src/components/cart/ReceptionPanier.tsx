'use client'

import { useEffect, useState } from 'react'
import { formatPrice } from '@/lib/utils'
import { COLISSIMO, MONDIAL_RELAY, formatShippingPrice } from '@/lib/shipping'
import { BODY_START_STORES } from '@/lib/shopify/types'
import { delaiRetrait } from '@/lib/panier-affichage'
import RelaisPanier from './RelaisPanier'

/** « 4,90 € ou 6,90 € » : point relais ou domicile, sous le seuil de la livraison offerte. */
export const PORT = `${formatShippingPrice(MONDIAL_RELAY.priceCents)} ou ${formatShippingPrice(COLISSIMO.priceCents)}`

const boutique = BODY_START_STORES.find((s) => s.isActive)

function useDelaiRetrait() {
  const [delai, setDelai] = useState(() => (boutique ? delaiRetrait(boutique.hours, new Date()) : 'Gratuit'))
  useEffect(() => {
    if (!boutique) return
    const t = setInterval(() => setDelai(delaiRetrait(boutique.hours, new Date())), 60_000)
    return () => clearInterval(t)
  }, [])
  return delai
}

/**
 * Comment le client reçoit sa commande et ce que ça coûte, avant le paiement :
 * les deux lignes du récapitulatif de la maquette, qu'on peut choisir. Tarifs de
 * lib/shipping. La livraison locale n'y est pas : zone limitée, jamais offerte.
 */
export default function ReceptionPanier({
  retrait,
  portOffert,
  seuil,
  enCours,
  onChoisir,
}: {
  retrait: boolean
  portOffert: boolean
  /** Montant de la livraison offerte, en euros. */
  seuil: number
  /** Panier en cours d'enregistrement (pas de `disabled` : le clavier y perdrait sa place). */
  enCours: boolean
  onChoisir: (retrait: boolean) => void
}) {
  const delai = useDelaiRetrait()
  const ligne = 'flex min-h-[44px] cursor-pointer items-center gap-2.5 leading-tight md:min-h-[34px]'
  const rond = 'h-[18px] w-[18px] flex-shrink-0 accent-ink'
  return (
    <fieldset aria-busy={enCours} className="text-[14.5px] text-ink-mute">
      <legend className="sr-only">Comment veux-tu recevoir ta commande{'\u00a0'}?</legend>
      {boutique && (
        <label className={ligne}>
          <input type="radio" name="reception" checked={retrait} onChange={() => onChoisir(true)} className={rond} />
          <span className={retrait ? 'text-ink' : undefined}>Retrait à {boutique.city.replace(/^\d+ /, '')}</span>
          <b className="ml-auto text-right font-semibold text-ink">{delai}</b>
        </label>
      )}
      <label className={ligne}>
        <input type="radio" name="reception" checked={!retrait} onChange={() => onChoisir(false)} className={rond} />
        <span className={retrait ? undefined : 'text-ink'}>Point relais ou domicile</span>
        <b className="ml-auto text-right font-semibold text-ink">
          {portOffert ? 'Offert' : PORT}
        </b>
      </label>
      {!retrait && (
        <div className="pl-7 text-[13.5px] leading-snug">
          <RelaisPanier />
          {/* Un code promo saisi au paiement fait baisser le total : sous le seuil, le port redevient payant (28/11/2026). */}
          {portOffert && (
            <p className="-mt-1.5 pb-1">
              Avec un code promo, il faut {formatPrice({ amount: seuil.toFixed(2), currencyCode: 'EUR' }).replace(',00', '')} après la remise.
            </p>
          )}
        </div>
      )}
    </fieldset>
  )
}
