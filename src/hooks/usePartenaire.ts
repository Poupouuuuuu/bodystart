'use client'

import { useCallback, useEffect, useState } from 'react'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import type { Espace } from '@/lib/partenaires/programme'

export type EspacePartenaire = Espace & { cagnotte: boolean }

/** Espace du partenaire connecté ; null pendant le chargement, si le programme est fermé ou en cas de panne. */
export function usePartenaire(): { espace: EspacePartenaire | null; panne: boolean; recharger: () => Promise<void> } {
  const [espace, setEspace] = useState<EspacePartenaire | null>(null)
  const [panne, setPanne] = useState(false)
  const recharger = useCallback(async () => {
    if (!PARTENAIRES_OUVERTS) return
    const res = await fetch('/api/partenaires/moi', { cache: 'no-store' }).catch(() => null)
    if (res?.ok) setEspace(await res.json())
    setPanne(!res?.ok)
  }, [])
  useEffect(() => void recharger(), [recharger])
  return { espace, panne, recharger }
}
