'use client'

import { useSyncExternalStore } from 'react'
import { lireCodeLien, suivreCodeLien } from '@/lib/partenaires/lien'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'

/** Code du lien suivi par le client, ou null. */
export const useCodeLien = (): string | null =>
  useSyncExternalStore(suivreCodeLien, () => (PARTENAIRES_OUVERTS ? lireCodeLien() : null), () => null)
