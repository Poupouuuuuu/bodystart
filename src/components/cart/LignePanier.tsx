'use client'

import Link from 'next/link'
import { Package } from 'lucide-react'
import Image from '@/components/ui/Image'
import BundleComposite from '@/components/pack/v2/BundleComposite'
import { estLigneCarte } from '@/lib/carte-cadeau'
import type { EtatPalier } from '@/lib/paliers'
import { motOffert, nomPalier } from '@/lib/panier-affichage'
import { getCartLineComponentImages } from '@/lib/shopify/bundle'
import type { CartItem } from '@/lib/shopify/types'
import { formatPoids } from '@/lib/typo'
import { cn, formatPrice } from '@/lib/utils'

const BOUTON_QTE = 'grid h-11 w-11 place-items-center text-[18px] disabled:opacity-30 md:h-9 md:w-9'

/** Une ligne du panier : photo du parfum choisi, nom, déclinaison, quantité, prix. */
export default function LignePanier({
  item,
  quantite,
  enCours,
  fige,
  cadeau,
  offert,
  prixAffiche,
  onQuantite,
  onRetirer,
  onVariante,
  onOuvrirFiche,
}: {
  item: CartItem
  /** Quantité affichée (celle du client, avant la réponse de Shopify). */
  quantite: number
  /** Prix pas encore confirmé par Shopify. */
  enCours: boolean
  fige: boolean
  /** Ligne cadeau d'un palier : quantité fixe, choix du parfum. */
  cadeau: { etat?: EtatPalier } | null
  offert: boolean
  /** Prix à montrer quand la gratuité est tombée sur un article identique (lib/paliers). */
  prixAffiche?: number
  onQuantite: (delta: number) => void
  onRetirer: () => void
  onVariante: (id: string) => void
  onOuvrirFiche: () => void
}) {
  const { product } = item.merchandise
  const image = item.merchandise.image ?? product.featuredImage
  // Pack sans image : pile des composants (BundleComposite).
  const composants = image ? [] : getCartLineComponentImages(item.merchandise)
  const href = `/products/${product.handle}`
  const variantes = cadeau?.etat?.variantesDispo ?? []
  const choixCadeau = variantes.length > 1
  // « Crunch Bar Peanut Butter Cup » → « Peanut Butter Cup » : le nom est déjà au-dessus.
  const parfumCadeau = (nom: string) => {
    const debut = cadeau?.etat ? `${nomPalier(cadeau.etat.palier)} ` : ''
    return debut && nom.startsWith(debut) ? nom.slice(debut.length) : nom
  }
  const retirer = (
    <button
      type="button"
      onClick={onRetirer}
      aria-label={`Retirer ${product.title} du panier`}
      className="min-h-[44px] text-[14px] text-ink-mute underline underline-offset-[3px] hover:text-ink md:min-h-[36px]"
    >
      Retirer
    </button>
  )

  return (
    <li className={cn('grid grid-cols-[76px_minmax(0,1fr)_auto] gap-3.5 border-b border-ligne py-3.5', fige && 'pointer-events-none opacity-60')}>
      <Link href={href} onClick={onOuvrirFiche} tabIndex={-1} aria-hidden="true" className="relative grid h-[92px] place-items-center overflow-hidden rounded-bouton bg-sage">
        {image ? (
          <Image src={image.url} alt="" fill className="object-contain p-2" sizes="76px" />
        ) : composants.length > 0 ? (
          <BundleComposite images={composants} alt="" variant="thumb" sizes="76px" />
        ) : (
          <Package className="h-7 w-7 text-ink/25" />
        )}
      </Link>

      <div className="min-w-0">
        <Link href={href} onClick={onOuvrirFiche} className="line-clamp-2 text-[15px] font-[650] leading-snug underline-offset-[3px] hover:underline">
          {product.title}
        </Link>
        {item.merchandise.title !== 'Default Title' && !choixCadeau && (
          <p className="mt-0.5 text-[14px] leading-snug text-ink-mute">{formatPoids(item.merchandise.title.split(' / ').join(', '))}</p>
        )}

        {cadeau ? (
          <div className="flex flex-wrap items-center gap-x-3.5">
            {retirer}
          </div>
        ) : estLigneCarte(item) ? (
          <div className="flex flex-wrap items-center gap-x-3.5 text-[14px] text-ink-mute">
            Une carte cadeau par commande
            {retirer}
          </div>
        ) : (
          <div className="mt-2 flex items-center gap-3.5">
            <div className="inline-flex rounded-bouton border border-contour">
              <button type="button" onClick={() => onQuantite(-1)} disabled={quantite <= 1} aria-label={`Réduire la quantité de ${product.title}`} className={BOUTON_QTE}>
                −
              </button>
              <span className="grid w-7 place-items-center text-[15px] tabular-nums" aria-live="polite">
                {quantite}
              </span>
              <button type="button" onClick={() => onQuantite(1)} aria-label={`Augmenter la quantité de ${product.title}`} className={BOUTON_QTE}>
                +
              </button>
            </div>
            {retirer}
          </div>
        )}
      </div>

      <div className="whitespace-nowrap text-right text-[15px] font-[650] tabular-nums">
        {offert ? (
          <>
            {motOffert(cadeau?.etat?.palier)}
            {item.cost.subtotalAmount && (
              <s className="block text-[13px] font-normal text-ink-mute">{formatPrice(item.cost.subtotalAmount)}</s>
            )}
          </>
        ) : (
          <span className={cn('transition-opacity', enCours && 'opacity-50')}>
            {formatPrice(
              prixAffiche !== undefined ? { amount: prixAffiche.toFixed(2), currencyCode: item.cost.totalAmount.currencyCode } : item.cost.totalAmount
            )}
          </span>
        )}
      </div>

      {/* Sur toute la largeur : « Dark Chocolate Peanut Butter » était coupé à 390 px. */}
      {choixCadeau && (
        <label className="col-span-3 -mt-1">
          <span className="sr-only">Parfum de ton cadeau</span>
          <select
            value={item.merchandise.id}
            onChange={(e) => onVariante(e.target.value)}
            className="h-11 w-full rounded-bouton border border-contour bg-white px-2.5 text-[16px] md:h-9 md:text-[14px]"
          >
            {variantes.map((v) => (
              <option key={v.id} value={v.id}>
                {parfumCadeau(v.nom)}
              </option>
            ))}
          </select>
        </label>
      )}
    </li>
  )
}
