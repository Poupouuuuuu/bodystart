'use client'

// Point relais Mondial Relay, sous la ligne « Point relais » du tiroir. La
// carte s'ouvre au choix de la ligne. Le paiement Shopify ne demande jamais le
// point : c'est ici ou nulle part, mais jamais obligatoire. Sans choix, ou si la
// carte de Mondial Relay ne répond pas (bloqueur de publicité, réseau, panne),
// la boutique prend le plus proche du domicile, comme écrit sur /livraison et
// /faq (procédure confirmée le 22/12/2026).

import { useCallback, useState } from 'react'
import dynamic from 'next/dynamic'
import { useCart } from '@/hooks/useCart'
import { useCustomer } from '@/context/CustomerContext'
import type { ParcelShop } from '@/lib/mondialRelay'
// Carte et widget chargés à l'ouverture seulement (~15 Ko gzip).
const MondialRelayPicker = dynamic(() => import('./MondialRelayPicker'), { ssr: false })

const LIEN = 'min-h-[44px] font-semibold text-ink underline underline-offset-[3px] md:min-h-[32px]'

export default function RelaisPanier({
  ouverte,
  onOuvrir,
  consigne = true,
}: {
  ouverte: boolean
  onOuvrir: (ouverte: boolean) => void
  /** Faux quand le rappel au-dessus de « Commander » dit déjà quoi cocher. */
  consigne?: boolean
}) {
  const { relayPickup, selectRelayPickup, clearRelayPickup } = useCart()
  const { customer } = useCustomer()
  const [enPanne, setEnPanne] = useState(false)

  const choisi = useCallback(
    (shop: ParcelShop) => {
      onOuvrir(false)
      void selectRelayPickup(shop)
    },
    [onOuvrir, selectRelayPickup]
  )
  const panne = useCallback(() => {
    onOuvrir(false)
    setEnPanne(true)
  }, [onOuvrir])

  // Code postal prérempli si on le connaît : relais déjà choisi, sinon
  // adresse par défaut du client connecté.
  const codePostal =
    relayPickup?.cpVille?.match(/\d{5}/)?.[0] ?? customer?.defaultAddress?.zip?.trim().match(/^\d{5}$/)?.[0]
  const ouvrir = () => {
    setEnPanne(false)
    onOuvrir(true)
  }

  return (
    <div className="pl-7 text-[13.5px] leading-snug">
      {relayPickup && <p className="text-ink">{relayPickup.complet}</p>}
      {enPanne && <p role="status">La carte des relais ne répond pas. Tu peux commander quand même.</p>}
      {consigne && <p>Au paiement, choisis la livraison Mondial Relay.</p>}
      <p className="-my-1 flex gap-5">
        <button type="button" onClick={ouvrir} aria-label={relayPickup ? 'Changer de point relais' : undefined} className={LIEN}>
          {relayPickup ? 'Changer' : enPanne ? 'Réessayer' : 'Choisir sur la carte'}
        </button>
        {relayPickup && (
          <button type="button" onClick={() => void clearRelayPickup()} aria-label="Retirer le point relais" className={LIEN}>
            Retirer
          </button>
        )}
      </p>
      {ouverte && (
        <MondialRelayPicker postCode={codePostal} onClose={() => onOuvrir(false)} onSelected={choisi} onUnavailable={panne} />
      )}
    </div>
  )
}
