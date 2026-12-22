'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import CarteVente from '@/components/home/accueil/CarteVente'
import { ONGLETS, type CleOnglet } from '@/lib/accueil-rayons'
import type { PastillesAccueil } from '@/lib/pastilles-accueil'
import type { ShopifyProduct } from '@/lib/shopify/types'
import { cn } from '@/lib/utils'

type ParOnglet = Record<CleOnglet, ShopifyProduct[]>

// Une seule demande pour tous les onglets, gardée d'un passage à l'autre.
let demande: Promise<ParOnglet> | null = null
function chargerOnglets(): Promise<ParOnglet> {
  demande ??= fetch('/api/accueil-rayons')
    .then((r) => {
      if (!r.ok) throw new Error(`accueil-rayons ${r.status}`)
      return r.json() as Promise<ParOnglet>
    })
    .catch((e) => {
      demande = null
      throw e
    })
  return demande
}

/**
 * « Les plus vendus », rendus avec la page, puis un onglet par famille. Les cartes des onglets arrivent au premier onglet touché
 * (/api/accueil-rayons) ; si elles ne viennent pas, le rayon s'ouvre.
 */
export default function Ventes({ produits, pastilles }: { produits: ShopifyProduct[]; pastilles: PastillesAccueil }) {
  const [cle, setCle] = useState<CleOnglet | 'tout'>('tout')
  const [parOnglet, setParOnglet] = useState<ParOnglet | null>(null)
  const [attente, setAttente] = useState<CleOnglet | null>(null)
  const voulu = useRef<CleOnglet | 'tout'>('tout')

  const onglet = ONGLETS.find((o) => o.cle === cle)
  const affiches = (onglet && parOnglet?.[onglet.cle]) || produits
  const liens = onglet?.liens ?? [{ label: 'Voir tous les produits', href: '/products' }]

  async function choisir(c: CleOnglet | 'tout') {
    voulu.current = c
    if (c === 'tout' || parOnglet) {
      setAttente(null)
      setCle(c)
      return
    }
    setAttente(c)
    try {
      const donnees = await chargerOnglets()
      setParOnglet(donnees)
      // Un autre onglet a pu être touché entre-temps : le dernier gagne.
      if (voulu.current === c) setCle(c)
    } catch {
      if (voulu.current === c) window.location.assign(ONGLETS.find((o) => o.cle === c)!.liens[0].href)
    } finally {
      if (voulu.current === c) setAttente(null)
    }
  }
  const precharger = () => {
    chargerOnglets().catch(() => {})
  }

  const actif = attente ?? cle
  return (
    <section id="meilleures-ventes" aria-labelledby="titre-ventes" className="pleine-largeur scroll-mt-20">
      <div className="mb-[22px] flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pt-[clamp(44px,5vw,76px)]">
        <h2 id="titre-ventes" aria-live="polite" className="text-[clamp(30px,3.6vw,46px)]">
          {onglet?.label ?? 'Les plus vendus'}
        </h2>
        <div
          role="group"
          aria-label="Choisir une famille de produits"
          className="piste gap-2 py-1"
        >
          {[{ cle: 'tout' as const, label: 'Tout' }, ...ONGLETS].map((o) => (
            <button
              key={o.cle}
              type="button"
              aria-pressed={actif === o.cle}
              onClick={() => choisir(o.cle)}
              onPointerEnter={o.cle === 'tout' ? undefined : precharger}
              onFocus={o.cle === 'tout' ? undefined : precharger}
              className="onglet"
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      <div
        aria-busy={attente !== null}
        className={cn(
          'grid grid-cols-2 gap-x-[3px] gap-y-7 transition-opacity duration-200 md:grid-cols-3 md:gap-y-[34px] min-[1061px]:grid-cols-4',
          attente && 'opacity-50'
        )}
      >
        {affiches.map((p) => (
          <CarteVente key={`${cle}-${p.id}`} product={p} pastille={pastilles[p.id]} />
        ))}
      </div>
      {affiches.length === 0 && <p className="text-ink-mute">Rien en stock ici pour le moment.</p>}

      <div className="mt-9 flex flex-wrap justify-center gap-2.5">
        {liens.map((l) => (
          <Link key={l.href} href={l.href} className="bouton bouton-clair">
            {l.label}
          </Link>
        ))}
      </div>
    </section>
  )
}
