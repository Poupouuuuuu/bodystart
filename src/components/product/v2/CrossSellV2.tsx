import { ProductCardShop } from '@/components/product/ProductCardShop'
import type { ShopifyProduct } from '@/lib/shopify/types'
import { cn } from '@/lib/utils'
import { availableFirst } from '@/lib/product-order'
import { varianteDuFormat } from '@/lib/choix-carte'
import { WHEY_EN_PREMIER } from '@/lib/merchandising'

/**
 * « À prendre avec » : la carte du catalogue, avec ses formats et ses prix.
 * Sélection inchangée (lib/merchandising, pickComplements), produits en stock
 * d'abord. Sous une créatine, la whey conseillée s'ouvre en 1 kg. Le rappel de livraison offerte est dans le panier.
 */
export default function CrossSellV2({ products, currentHandle, sousCreatine = false }: { products: ShopifyProduct[]; currentHandle: string; sousCreatine?: boolean }) {
  const items = availableFirst(products.filter((p) => p.handle !== currentHandle)).slice(0, 4)
  if (items.length === 0) return null
  return (
    <section aria-labelledby="titre-avec" className="pleine-largeur pt-[clamp(44px,5vw,76px)]">
      <h2 id="titre-avec" className="mb-[22px] text-section">
        À prendre avec
      </h2>
      {/* 3 produits quand une famille manque (un seul par famille, lib/merchandising) :
          grille de 3, et piste à faire glisser sur téléphone, sans case vide. */}
      <div
        className={cn(
          'gap-x-grille',
          items.length === 3
            ? 'piste snap-x min-[761px]:mx-0 min-[761px]:grid min-[761px]:grid-cols-3 min-[761px]:px-0 max-[760px]:[&>*]:flex-[0_0_42vw] max-[760px]:[&>*]:snap-start'
            : 'grid grid-cols-2 gap-y-7 min-[1061px]:grid-cols-4'
        )}
      >
        {items.map((p) => (
          <ProductCardShop key={p.id} product={p} varianteId={sousCreatine && p.handle === WHEY_EN_PREMIER.handle && p.carte?.choix ? varianteDuFormat(p.carte.choix, WHEY_EN_PREMIER.format) : null} />
        ))}
      </div>
    </section>
  )
}
