import type { Metadata } from 'next'
import FicheProduit, { metadataFiche } from '@/components/product/v2/FicheProduit'
import { getProducts } from '@/lib/shopify'

// ISR 3 min (sprint perf 2026-07-04) : la page était en revalidate=0 +
// force-no-store « pour le stock C&C temps réel » → TTFB ~600 ms mesuré en prod
// (rendu SSR complet + 4-5 appels Shopify à CHAQUE vue, y compris Googlebot).
// Le stock boutique est désormais fetché CÔTÉ CLIENT par BuyBoxV2 via
// /api/inventory?productId=… (toujours temps réel), donc la page peut être
// servie depuis le cache CDN. notFound() sous ISR émet un vrai 404 (le quirk
// 200 ne concernait que force-dynamic). Nouveau produit → généré à la 1re
// visite (dynamicParams par défaut).
export const revalidate = 180

// Pré-génère le catalogue au build → cache chaud dès le deploy.
// Best-effort : si Shopify est indisponible au build, on retombe sur la
// génération à la demande plutôt que de faire échouer le build.
export async function generateStaticParams() {
  try {
    const { nodes } = await getProducts({ first: 250 })
    return nodes.map((p) => ({ handle: p.handle }))
  } catch (err) {
    console.error('[ProductPage] generateStaticParams failed (fallback on-demand):', err)
    return []
  }
}

// async depuis Next 15 : params est une Promise, à await avant usage.
type Props = { params: Promise<{ handle: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return metadataFiche((await params).handle)
}

export default async function ProductPage({ params }: Props) {
  return <FicheProduit handle={(await params).handle} />
}
