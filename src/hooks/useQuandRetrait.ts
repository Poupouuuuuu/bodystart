'use client'

import { quandRetrait } from '@/lib/panier-affichage'
import { BODY_START_STORES } from '@/lib/shopify/types'
import { useMaintenant } from './useMaintenant'

const boutique = BODY_START_STORES.find((s) => s.isActive)

/** Jour du retrait en boutique : « immédiat », « lundi 28/12 à 11 h ». null au premier rendu. */
export function useQuandRetrait(): string | null {
  const maintenant = useMaintenant()
  return boutique && maintenant ? quandRetrait(boutique.hours, maintenant) : null
}
