'use client'

import { useEffect, useState } from 'react'
import { quandRetrait } from '@/lib/panier-affichage'
import { BODY_START_STORES } from '@/lib/shopify/types'

const boutique = BODY_START_STORES.find((s) => s.isActive)

/**
 * Jour du retrait en boutique, tenu à jour : « immédiat », « lundi 28/12 à 11 h ».
 * null au premier rendu : les pages sont gardées en cache, l'heure du serveur
 * n'est pas celle du client.
 */
export function useQuandRetrait(): string | null {
  const [quand, setQuand] = useState<string | null>(null)
  useEffect(() => {
    if (!boutique) return
    const lire = () => setQuand(quandRetrait(boutique.hours, new Date()))
    lire()
    const t = setInterval(lire, 60_000)
    return () => clearInterval(t)
  }, [])
  return quand
}
