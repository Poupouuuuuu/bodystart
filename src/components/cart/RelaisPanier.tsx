'use client'

// Point relais Mondial Relay, sous la ligne « Point relais ou domicile » du
// tiroir. Facultatif, et le paiement Shopify ne le demande jamais (4 commandes
// sur 6 parties sans relais, #2325) : la phrase le dit. Sans choix, la boutique
// prend le plus proche du domicile, comme écrit sur /livraison et /faq
// (procédure confirmée le 22/12/2026). Toujours à l'écran en mode livraison : plus bas, il sortait du
// premier écran et la 1re commande Mondial Relay du site (#1954) est partie
// sans relais. Masqué si le widget ne charge pas (bloqueur de publicité, réseau).

import { useState, useCallback } from 'react'
import dynamic from 'next/dynamic'
import { useCart } from '@/hooks/useCart'
import { useCustomer } from '@/context/CustomerContext'
import type { ParcelShop } from '@/lib/mondialRelay'
// Carte et widget chargés à l'ouverture seulement (~15 Ko gzip).
const MondialRelayPicker = dynamic(() => import('./MondialRelayPicker'), { ssr: false })

const LIEN = 'min-h-[44px] font-semibold text-ink underline underline-offset-[3px] md:min-h-[32px]'
// Même zone tactile de 44 px, posée par-dessus : dans une phrase, la hauteur du bouton écartait les lignes.
const LIEN_PHRASE =
  "relative font-semibold text-ink underline underline-offset-[3px] after:absolute after:inset-x-0 after:-top-2 after:-bottom-[17px] after:content-['']"

export default function RelaisPanier() {
  const { relayPickup, selectRelayPickup, clearRelayPickup } = useCart()
  const { customer } = useCustomer()
  const [open, setOpen] = useState(false)
  const [unavailable, setUnavailable] = useState(false)

  const handleSelected = useCallback(
    (shop: ParcelShop) => {
      setOpen(false)
      void selectRelayPickup(shop)
    },
    [selectRelayPickup]
  )

  const handleUnavailable = useCallback(() => {
    setOpen(false)
    setUnavailable(true)
  }, [])

  if (unavailable) return null

  // Code postal prérempli si on le connaît : relais déjà choisi, sinon
  // adresse par défaut du client connecté.
  const prefillPostCode =
    relayPickup?.cpVille?.match(/\d{5}/)?.[0] ?? customer?.defaultAddress?.zip?.trim().match(/^\d{5}$/)?.[0]

  return (
    <>
      {relayPickup ? (
        <div className="-mt-1">
          <p className="text-ink">
            {[relayPickup.name, relayPickup.cpVille].filter(Boolean).join(', ')}
          </p>
          <p>Au paiement, choisis la livraison Mondial Relay.</p>
          <p className="-my-1 flex gap-5">
            <button type="button" onClick={() => setOpen(true)} aria-label="Modifier le point relais" className={LIEN}>
              Modifier
            </button>
            <button type="button" onClick={() => void clearRelayPickup()} aria-label="Retirer le point relais" className={LIEN}>
              Retirer
            </button>
          </p>
        </div>
      ) : (
        <p className="pb-2">
          <button type="button" onClick={() => setOpen(true)} className={LIEN_PHRASE}>
            Choisis ton point relais
          </button>{' '}
          ici{'\u00a0'}: le paiement ne le demande pas. Sinon, on prend le plus proche de ton adresse.
        </p>
      )}

      {open && (
        <MondialRelayPicker
          postCode={prefillPostCode}
          onClose={() => setOpen(false)}
          onSelected={handleSelected}
          onUnavailable={handleUnavailable}
        />
      )}
    </>
  )
}
