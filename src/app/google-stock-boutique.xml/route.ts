/**
 * GET /google-stock-boutique.xml : articles en stock à Coignières, pour les
 * fiches locales gratuites de Google. Mêmes identifiants que /google-feed.xml,
 * qui donne le titre, le prix et la photo. Cache d'une heure (ISR + CDN).
 */
import { fluxGoogle, reponseXml } from '@/lib/shopify/flux-google'

export const revalidate = 3600
export const runtime = 'nodejs'

export async function GET() {
  return reponseXml((await fluxGoogle()).stock)
}
