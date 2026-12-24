'use client'

import { useEffect, useState } from 'react'

/**
 * Heure du client, tenue à jour chaque minute. null au premier rendu : les pages
 * sont gardées en cache, l'heure du serveur n'est pas celle du client.
 */
export function useMaintenant(): Date | null {
  const [maintenant, setMaintenant] = useState<Date | null>(null)
  useEffect(() => {
    const lire = () => setMaintenant(new Date())
    lire()
    const t = setInterval(lire, 60_000)
    return () => clearInterval(t)
  }, [])
  return maintenant
}
