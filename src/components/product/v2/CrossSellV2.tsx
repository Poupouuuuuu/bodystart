import { ProductCardShop } from '@/components/product/ProductCardShop'
import type { ShopifyProduct } from '@/lib/shopify/types'
import { cn } from '@/lib/utils'
import { availableFirst } from '@/lib/product-order'

/**
 * « À prendre avec » : la carte du catalogue, avec ses formats et ses prix.
 * Sélection inchangée (lib/merchandising, pickComplements), produits en stock
 * d'abord. Le rappel de livraison offerte est dans le panier.
 */
export default function CrossSellV2({ products, currentHandle }: { products: ShopifyProduct[]; currentHandle: string }) {
  const items = availableFirst(products.filter((p) => p.handle !== currentHandle)).slice(0, 4)
  if (items.length === 0) return null
  return (
    <section aria-labelledby="titre-avec" className="pleine-largeur pt-[clamp(44px,5vw,76px)]">
      <h2 id="titre-avec" className="mb-[22px] text-[clamp(30px,3.6vw,46px)]">
        À prendre avec
      </h2>
      {/* Souvent 3 produits : un seul par famille (lib/merchandising), la rangée s'adapte. */}
      <div
        className={cn(
          'grid grid-cols-2 gap-x-[3px] gap-y-7',
          items.length === 3 ? 'min-[761px]:grid-cols-3' : 'min-[1061px]:grid-cols-4'
        )}
      >
        {items.map((p) => (
          <ProductCardShop key={p.id} product={p} />
        ))}
      </div>
    </section>
  )
}
