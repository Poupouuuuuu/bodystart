/**
 * GET /google-feed.xml : flux produit de Google Merchant Center, un article par
 * variante. Lecture et règles : lib/shopify/flux-google et lib/google-feed.
 * Cache d'une heure (ISR + CDN).
 */
import { fluxGoogle, reponseXml } from '@/lib/shopify/flux-google'

export const revalidate = 3600
export const runtime = 'nodejs'

export async function GET() {
  const { xml, counters: c } = await fluxGoogle()
  console.log(`[google-feed] ${c.items} items | produits exclus: ${c.skippedProducts} | variantes masquées: ${c.skippedHidden} | sans image: ${c.skippedNoImage} | sans prix: ${c.skippedNoPrice}`)
  return reponseXml(xml)
}
