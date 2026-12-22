import { NextResponse } from 'next/server'
import { getProducts } from '@/lib/shopify'
import { handlesVedettes } from '@/lib/shopify/vedettes'
import { offresDesCartes } from '@/lib/offres-cartes'
import { produitsParOnglet } from '@/lib/accueil-rayons'

// Cartes des onglets de l'accueil (Protéines, Créatine…), demandées au premier
// onglet touché : dans la page, elles pèseraient sur chaque visite pour un
// geste que peu de clients font. Lecture seule, sans donnée personnelle, en
// cache une heure sur le CDN comme l'accueil. En échec, l'onglet ouvre le rayon.
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const [catalogue, vedettes] = await Promise.all([
      getProducts({ first: 250, sortKey: 'BEST_SELLING', offres: offresDesCartes() }),
      handlesVedettes(),
    ])
    return NextResponse.json(produitsParOnglet(catalogue.nodes, vedettes), {
      headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=600' },
    })
  } catch (err) {
    console.error('[api/accueil-rayons] catalogue illisible :', err)
    return NextResponse.json({ error: 'indisponible' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
