// GET : relevé de la cagnotte pour l'équipe et Finances (aucun client, que des
// totaux). ?format=csv : fichier à ouvrir dans un tableur. ?jour=AAAA-MM-JJ :
// un relevé gardé (chaque lundi et au 31/12).
import { NextRequest, NextResponse } from 'next/server'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { releve } from '@/lib/fidelite/moteur'
import { csvDuReleve, type Releve } from '@/lib/fidelite/releve'
import { requireAdmin } from '@/lib/loyalty/admin'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const acces = await requireAdmin()
  if (!acces.ok) return NextResponse.json({ error: acces.status === 401 ? 'unauthorized' : 'forbidden' }, { status: acces.status })
  if (!CAGNOTTE_OUVERTE) return NextResponse.json({ error: 'fermee' }, { status: 404 })
  const client = getLoyaltyAdminClient()
  const jour = req.nextUrl.searchParams.get('jour')
  try {
    const gardes = await client.from('fidelite_releves').select('jour, contenu').order('jour', { ascending: false }).limit(60)
    if (gardes.error) throw new Error(gardes.error.message)
    const lignes = (gardes.data ?? []) as { jour: string; contenu: Releve }[]
    const contenu = jour ? lignes.find((l) => l.jour === jour)?.contenu : ((await releve(client)) as unknown as Releve)
    if (!contenu) return NextResponse.json({ error: 'introuvable' }, { status: 404 })
    if (req.nextUrl.searchParams.get('format') === 'csv') {
      return new NextResponse(csvDuReleve(contenu), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="cagnotte-${jour ?? contenu.le.slice(0, 10)}.csv"`,
          'Cache-Control': 'private, no-store',
        },
      })
    }
    return NextResponse.json({ releve: contenu, gardes: lignes.map((l) => l.jour) }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (err) {
    console.error('[admin/releve]', err)
    return NextResponse.json({ error: 'indisponible' }, { status: 500 })
  }
}
