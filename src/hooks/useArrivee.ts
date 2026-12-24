'use client'

import { arriveeEstimee, texteArrivee } from '@/lib/arrivee'
import { COLISSIMO, MONDIAL_RELAY } from '@/lib/shipping'
import { BODY_START_STORES } from '@/lib/shopify/types'
import { useMaintenant } from './useMaintenant'

const boutique = BODY_START_STORES.find((s) => s.isActive)

/** Dates d'arrivée estimées d'une commande passée maintenant, en toutes lettres. null au premier rendu. */
export function useArrivee(bref = false): { relais: string; domicile: string } | null {
  const maintenant = useMaintenant()
  if (!boutique || !maintenant) return null
  const lire = (delai: [number, number] | null) => {
    const a = delai && arriveeEstimee(boutique.hours, delai, maintenant)
    return a && texteArrivee(a, bref)
  }
  const relais = lire(MONDIAL_RELAY.transitDays)
  const domicile = lire(COLISSIMO.transitDays)
  return relais && domicile ? { relais, domicile } : null
}
