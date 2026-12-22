'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useCart } from '@/hooks/useCart'
import { VALIDITE_CARTE } from '@/lib/carte-cadeau'
import { LIEN_CARTE_CADEAU } from '@/lib/menu'
import { cn } from '@/lib/utils'

export interface MontantCarte {
  id: string
  euros: number
}

/**
 * Carte cadeau sur l'accueil : montant, puis panier. Montants et variantes
 * lus dans Shopify (page.tsx) ; le bloc n'existe que si la carte est publiée.
 * Une seule carte par commande : CartContext remplace celle du panier.
 */
export default function CarteCadeau({ montants }: { montants: MontantCarte[] }) {
  const { addItem } = useCart()
  const [choisi, setChoisi] = useState(montants[Math.min(1, montants.length - 1)])
  const [etat, setEtat] = useState<'pret' | 'ajout' | 'fait'>('pret')

  useEffect(() => {
    if (etat !== 'fait') return
    const t = setTimeout(() => setEtat('pret'), 1500)
    return () => clearTimeout(t)
  }, [etat])

  async function ajouter() {
    if (etat === 'ajout') return
    setEtat('ajout')
    setEtat((await addItem(choisi.id)) ? 'fait' : 'pret')
  }

  return (
    <section id="carte-cadeau" aria-labelledby="titre-carte-cadeau" className="grid scroll-mt-20 bg-sage min-[761px]:grid-cols-2">
      <div aria-hidden="true" className="grid place-items-center px-6 py-[clamp(34px,6vw,90px)]">
        <div className="relative flex aspect-[1.586] w-[min(430px,100%)] -rotate-[5deg] flex-col justify-between overflow-hidden rounded-[16px] bg-[#0d0d0d] p-[7%] text-white shadow-[inset_0_2px_0_#2c2c2c,0_34px_44px_-18px_#00000066]">
          <span className="absolute -bottom-[20%] -right-[7%] aspect-[463/359] h-[105%] bg-[url(/accueil/embleme-blanc.svg)] bg-contain bg-no-repeat opacity-[0.13]" />
          <span className="mot-marque relative text-[clamp(20px,2.4vw,30px)]">BODYSTART</span>
          <span className="relative text-[15px] text-[#cfcdc8]">Carte cadeau de {choisi.euros}&nbsp;€</span>
        </div>
      </div>
      <div className="self-center py-[clamp(30px,5vw,80px)] pl-[var(--marge-gauche)] pr-[var(--marge-droite)] max-[760px]:pt-0 min-[761px]:pl-0">
        <h2 id="titre-carte-cadeau" className="text-[clamp(30px,3.6vw,46px)]">
          Offre une carte cadeau
        </h2>
        <p className="mb-5 mt-3.5 max-w-[42ch]">
          Valable {VALIDITE_CARTE}, en boutique et sur le site. Code reçu par e-mail.
        </p>
        <div role="group" aria-label="Montant de la carte" className="mb-4 flex flex-wrap gap-2">
          {montants.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={m.id === choisi.id}
              onClick={() => setChoisi(m)}
              className={cn(
                'min-h-[54px] min-w-[84px] border-[1.5px] border-ink text-[18px] font-bold tabular-nums transition-colors',
                m.id === choisi.id ? 'bg-ink text-white' : 'hover:bg-white'
              )}
            >
              {m.euros}&nbsp;€
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <button type="button" onClick={ajouter} aria-busy={etat === 'ajout'} className="bouton bouton-achat survol-achat">
            <span aria-live="polite">{etat === 'fait' ? 'Ajoutée' : etat === 'ajout' ? 'Ajout…' : 'Ajouter au panier'}</span>
          </button>
          <Link
            href={LIEN_CARTE_CADEAU.href}
            className="inline-flex min-h-[44px] items-center font-medium underline underline-offset-[3px]"
          >
            Comment ça marche
          </Link>
        </div>
      </div>
    </section>
  )
}
