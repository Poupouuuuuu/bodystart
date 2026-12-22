'use client'

import { useState } from 'react'
import Link from 'next/link'
import Image from '@/components/ui/Image'
import StockAlertForm from '@/components/product/v2/StockAlertForm'
import { useCart } from '@/hooks/useCart'
import { choixLigne, detailCommande, payeLigne, statutCommande, type CommandeCompte, type LigneCommande } from '@/lib/compte'
import { cn, formatPrice } from '@/lib/utils'

const eur = (cents: number) => formatPrice({ amount: (cents / 100).toFixed(2), currencyCode: 'EUR' })
const jour = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })
const PETIT = '!min-h-[46px] !px-5 max-[520px]:w-full'

/** Racheter si c'est en vente, sinon l'alerte de retour en stock. */
function ActionAchat({ ligne, onAlerte, alerte }: { ligne: LigneCommande; onAlerte: () => void; alerte: boolean }) {
  const { addItem } = useCart()
  const [etat, setEtat] = useState<'pret' | 'ajout' | 'fait'>('pret')
  const v = ligne.variant
  if (v?.product?.isGiftCard) return null
  if (!v?.id || !v.product) return <p className="text-[14px] text-ink-mute">Plus au catalogue</p>
  if (!v.availableForSale) {
    return (
      <button type="button" onClick={onAlerte} aria-expanded={alerte} className={cn('bouton bouton-clair', PETIT)}>
        Me prévenir du retour
      </button>
    )
  }
  async function racheter(id: string) {
    if (etat === 'ajout') return
    setEtat('ajout')
    setEtat((await addItem(id)) ? 'fait' : 'pret')
    setTimeout(() => setEtat('pret'), 1500)
  }
  return (
    <button
      type="button"
      onClick={() => racheter(v.id!)}
      aria-busy={etat === 'ajout'}
      aria-label={`Racheter ${ligne.title}`}
      className={cn('bouton bouton-achat survol-achat', PETIT)}
    >
      {etat === 'ajout' ? 'Ajout…' : etat === 'fait' ? 'Ajouté' : 'Racheter'}
    </button>
  )
}

function Ligne({ ligne }: { ligne: LigneCommande }) {
  const [alerte, setAlerte] = useState(false)
  const paye = payeLigne(ligne)
  const v = ligne.variant
  const photo = v?.image ?? ligne.photo
  const rendu = ligne.currentQuantity === 0
  const choix = [choixLigne(ligne), ligne.quantity > 1 ? `x\u00a0${ligne.quantity}` : ''].filter(Boolean).join(', ')
  return (
    <li className="border-t border-ligne py-3.5 first:border-t-0">
      <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-x-[18px] gap-y-3 min-[521px]:grid-cols-[92px_minmax(0,1fr)_auto]">
        <span className="relative block h-[92px] overflow-hidden rounded-carte bg-sage min-[521px]:h-[106px]">
          {photo && <Image src={photo.url} alt="" fill sizes="92px" className="object-contain p-2" />}
        </span>
        <div>
          <p className="font-[650] leading-[1.3]">
            {v?.product ? (
              <Link href={`/products/${v.product.handle}`} className="underline-offset-[3px] hover:underline">
                {ligne.title}
              </Link>
            ) : (
              ligne.title
            )}
          </p>
          {choix && <p className="mt-0.5 text-[15px] text-ink-mute">{choix}</p>}
          <p className="mt-1 text-[15px] tabular-nums">
            {paye === 0 ? 'Offert' : eur(paye)}
            {rendu && <span className="text-ink-mute">, retourné</span>}
          </p>
        </div>
        {paye > 0 && (
          <div className="max-[520px]:col-span-2">
            <ActionAchat ligne={ligne} alerte={alerte} onAlerte={() => setAlerte((a) => !a)} />
          </div>
        )}
      </div>
      {alerte && v?.id && (
        <div className="mt-1 max-w-[460px]">
          <StockAlertForm variantId={v.id} />
        </div>
      )}
    </li>
  )
}

/** Toutes les commandes du compte : produits, montants payés, rachat. */
export default function MesAchats({ commandes }: { commandes: CommandeCompte[] }) {
  if (commandes.length === 0) {
    return (
      <div className="border-t border-ligne pt-6">
        <p className="max-w-[44ch]">Rien pour l&apos;instant. Tes commandes apparaîtront ici, avec leur suivi.</p>
        <Link href="/products" className="bouton mt-[18px]">
          Voir les produits
        </Link>
      </div>
    )
  }
  return (
    <div className="space-y-9">
      {commandes.map((c) => (
        <article key={c.id} aria-label={`Commande ${c.orderNumber}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-ligne pb-2.5">
            <h3 className="font-sans text-[16px]">
              {jour(c.processedAt)} <span className="font-normal text-ink-mute">· commande {c.orderNumber}</span>
            </h3>
            <p className="text-[15px] font-medium">{statutCommande(c)}</p>
          </div>
          <ul>
            {c.lineItems.nodes.map((l, i) => (
              <Ligne key={`${l.variant?.id ?? l.title}-${i}`} ligne={l} />
            ))}
          </ul>
          <details className="group text-[15px]">
            <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center gap-2 underline underline-offset-[3px] [&::-webkit-details-marker]:hidden">
              Total {eur(detailCommande(c).find((l) => l.fort)!.cents)}, voir le détail
            </summary>
            <dl className="max-w-[340px] space-y-1 pb-2 pt-1 tabular-nums">
              {detailCommande(c).map((l) => (
                <div key={l.label} className={cn('flex justify-between gap-6', l.fort && 'font-[650]')}>
                  <dt>{l.label}</dt>
                  <dd>{l.cents === 0 && l.label === 'Livraison' ? 'Offerte' : `${l.cents < 0 ? '−\u00a0' : ''}${eur(Math.abs(l.cents))}`}</dd>
                </div>
              ))}
            </dl>
          </details>
        </article>
      ))}
    </div>
  )
}
