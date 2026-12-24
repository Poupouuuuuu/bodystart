'use client'

import { useEffect, useRef, useState } from 'react'
import { formatPrice } from '@/lib/utils'
import { COLISSIMO, MONDIAL_RELAY, formatShippingPrice } from '@/lib/shipping'
import { BODY_START_STORES } from '@/lib/shopify/types'
import { delaiRetrait } from '@/lib/panier-affichage'
import { useArrivee } from '@/hooks/useArrivee'
import type { Reception } from '@/lib/mondialRelay'
import RelaisPanier from './RelaisPanier'

const PRIX = {
  relais: formatShippingPrice(MONDIAL_RELAY.priceCents),
  domicile: formatShippingPrice(COLISSIMO.priceCents),
}

const boutique = BODY_START_STORES.find((s) => s.isActive)

/** Coût de la réception, rappelé sous le total sur téléphone (le choix est plus haut dans le défilement). */
export function rappelReception(reception: Reception | null, portOffert: boolean): string {
  if (reception === 'retrait') return 'Retrait gratuit à Coignières'
  // Pas encore choisi : la ligne invite à le faire, un toucher y mène.
  if (!reception) return `Choisis\u00a0: retrait gratuit ou livraison ${portOffert ? 'offerte' : `dès ${PRIX.relais}`}`
  const nom = reception === 'relais' ? 'Point relais' : 'Domicile'
  return portOffert ? `${nom} offert` : `Dont ${nom.toLowerCase()}\u00a0: ${PRIX[reception]}`
}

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
 * Comment le client reçoit sa commande et ce que ça coûte, avant le paiement.
 * Trois choix séparés, aucun coché d'avance (option B, 23/12/2026) : « Point
 * relais ou domicile » coché par défaut ne demandait aucun geste, et 3
 * commandes sur 4 en décembre sont parties sans point relais. « Point relais »
 * ouvre la carte tout de suite. Rien ici ne bloque le paiement. Tarifs de
 * lib/shipping. La livraison locale n'y est pas : zone limitée, jamais offerte.
 */
export default function ReceptionPanier({
  reception,
  portOffert,
  seuil,
  enCours,
  onChoisir,
}: {
  reception: Reception | null
  portOffert: boolean
  /** Montant de la livraison offerte, en euros. */
  seuil: number
  /** Panier en cours d'enregistrement (pas de `disabled` : le clavier y perdrait sa place). */
  enCours: boolean
  onChoisir: (reception: Reception) => void
}) {
  const delai = useDelaiRetrait()
  const arrivee = useArrivee()
  const [carte, setCarte] = useState(false)
  // Au clavier, les flèches passent d'un choix à l'autre : la carte ne s'ouvre
  // alors pas toute seule, le lien « Choisir sur la carte » le fait.
  const pointeur = useRef(false)
  const lignes: { mode: Reception; libelle: string; prix: string }[] = [
    ...(boutique ? [{ mode: 'retrait' as const, libelle: `Retrait à ${boutique.city.replace(/^\d+ /, '')}`, prix: delai }] : []),
    { mode: 'relais', libelle: 'Point relais', prix: portOffert ? 'Offert' : PRIX.relais },
    { mode: 'domicile', libelle: 'Domicile', prix: portOffert ? 'Offert' : PRIX.domicile },
  ]
  return (
    <fieldset aria-busy={enCours} className="text-[14.5px] text-ink-mute">
      <legend className={reception ? 'sr-only' : 'pb-0.5 pt-1.5 font-semibold text-ink'}>Comment veux-tu recevoir ta commande{'\u00a0'}?</legend>
      {lignes.map(({ mode, libelle, prix }) => (
        <div key={mode}>
          <label
            className="flex min-h-[44px] cursor-pointer items-center gap-2.5 leading-tight md:min-h-[34px]"
            onPointerDown={() => (pointeur.current = true)}
            onKeyDown={() => (pointeur.current = false)}
          >
            <input
              type="radio"
              name="reception"
              checked={reception === mode}
              onChange={() => {
                if (enCours) return
                onChoisir(mode)
                if (mode === 'relais' && pointeur.current) setCarte(true)
              }}
              className="h-[18px] w-[18px] flex-shrink-0 accent-ink"
            />
            <span className={reception === mode ? 'text-ink' : undefined}>{libelle}</span>
            <b className="ml-auto text-right font-semibold text-ink">{prix}</b>
          </label>
          {reception === mode && mode === 'relais' && <RelaisPanier ouverte={carte} onOuvrir={setCarte} />}
          {/* Rien à rechoisir au paiement quand Shopify coche déjà ce mode ; sinon, le
              rappel est au-dessus de « Commander » (rappelModeAuPaiement). */}
          {reception === mode && mode !== 'retrait' && arrivee && (
            <p className="pb-2 pl-7 text-[13.5px] leading-snug">Arrivée estimée {arrivee[mode]}.</p>
          )}
        </div>
      ))}
      {/* Un code promo saisi au paiement fait baisser le total : sous le seuil, le port redevient payant (28/11/2026). */}
      {portOffert && reception !== 'retrait' && (
        <p className="pb-2 text-[13.5px] leading-snug">
          Livraison offerte{'\u00a0'}: avec un code promo, il faut {formatPrice({ amount: seuil.toFixed(2), currencyCode: 'EUR' }).replace(',00', '')} après la remise.
        </p>
      )}
    </fieldset>
  )
}
