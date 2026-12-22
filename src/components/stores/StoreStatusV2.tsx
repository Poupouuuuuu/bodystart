'use client'

import { useEffect, useState } from 'react'
import { statutOuverture, type PlageHoraire } from '@/lib/store-hours'

/**
 * Statut d'ouverture en temps réel (heure de Paris) de la page boutique. Même
 * calcul que le panier et la page conseil (`statutOuverture`) : dimanche,
 * jours fermés des fêtes et horaires réduits compris.
 */
export default function StoreStatusV2({ hours }: { hours: PlageHoraire[] }) {
  const [statut, setStatut] = useState<{ ouvert: boolean; libelle: string } | null>(null)

  useEffect(() => {
    const maj = () => setStatut(statutOuverture(hours, new Date()))
    maj()
    const id = setInterval(maj, 60_000)
    return () => clearInterval(id)
  }, [hours])

  // Rendu serveur (et sans JS) : les horaires, jamais « Ouvert ». La page est
  // en cache : le HTML affichait « Ouvert » la nuit et le dimanche (audit du
  // 10/10/2026). Le statut réel n'apparaît qu'une fois calculé dans le navigateur.
  return (
    <span className="inline-flex items-center gap-2 self-start rounded-pastille bg-sage px-3 py-1 text-[12px] font-semibold text-ink">
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-rond ${statut?.ouvert ? 'bg-ink' : 'border border-ink'}`}
      />
      {statut ? statut.libelle : <>Lun. au sam. · 11&nbsp;h à 19&nbsp;h</>}
    </span>
  )
}
