import type { Metadata } from 'next'
import ListeProduits from '@/components/liste/ListeProduits'
import TeteListe from '@/components/liste/TeteListe'
import { getCatalogue } from '@/lib/shopify/catalogue'
import { buildPageMetadata } from '@/lib/seo'

// 60s : compromis entre fraicheur stock et limite rate Shopify Admin.
// Pour 57+ produits avec fetch batch d'inventaire, on cache 1 min.
export const revalidate = 60

export const metadata: Metadata = buildPageMetadata({
  path: '/products',
  title: 'Tous les produits',
  description: 'Découvrez toute la gamme BodyStart Nutrition : protéines, vitamines, créatine, BCAA et plus.',
})

export default async function ProductsPage() {
  // Données partagées avec /products/page/N (lib/shopify/catalogue).
  const { products, stockByProductId } = await getCatalogue()

  return (
    <div className="pb-[clamp(44px,5vw,76px)]">
      <TeteListe fil={[{ label: 'Accueil', href: '/' }, { label: 'Tous les produits' }]} titre="Tous les produits" />
      <ListeProduits produits={products} stockByProductId={stockByProductId} parPages />
    </div>
  )
}
