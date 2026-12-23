// GET : clés des bandeaux coupés dans Shopify (lib/shopify/bandeau-coupe). Appelé
// par le header seulement pendant un bandeau qui a une clé. Gardé 30 secondes.
import { NextResponse } from 'next/server'
import { clesCoupees } from '@/lib/shopify/bandeau-coupe'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  try {
    return NextResponse.json({ coupes: await clesCoupees() }, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=30' } })
  } catch (err) {
    console.error('[bandeau]', err)
    return NextResponse.json({ coupes: [] }, { headers: { 'Cache-Control': 'no-store' } })
  }
}
