'use client'

import { useEffect, useState } from 'react'
import { OFFRE_BOUTIQUE, offreBoutiqueActive } from '@/lib/fermetures'

/**
 * Conditions de l'offre annoncée par le bandeau (lib/fermetures). Mêmes dates,
 * même interrupteur dans Shopify. `visible` : état au rendu du serveur, que le
 * navigateur corrige (page en cache jusqu'à 15 minutes).
 */
export default function OffreBoutique({ visible }: { visible: boolean }) {
  const [montree, setMontree] = useState(visible)
  useEffect(() => {
    const active = offreBoutiqueActive(new Date())
    setMontree(active)
    if (!active) return
    fetch('/api/bandeau')
      .then((r) => (r.ok ? (r.json() as Promise<{ coupes: string[] }>) : null))
      .then((r) => r?.coupes.includes(OFFRE_BOUTIQUE.cle) && setMontree(false))
      .catch(() => {})
  }, [])
  if (!montree) return null
  return (
    <section aria-labelledby="offre-boutique" className="pb-8">
      <div className="container">
        <div className="max-w-3xl rounded-2xl bg-ink p-6 text-white md:p-8">
          <h2 id="offre-boutique" className="text-[24px] text-white md:text-[30px]">
            {OFFRE_BOUTIQUE.titre}
          </h2>
          {OFFRE_BOUTIQUE.lignes.map((l, i) => (
            <p key={l} className={i === 0 ? 'mt-3 text-[17px] font-semibold leading-snug' : 'mt-2.5 text-[15px] leading-[1.6] text-white/85'}>
              {l}
            </p>
          ))}
        </div>
      </div>
    </section>
  )
}
