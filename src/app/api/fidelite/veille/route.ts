import { NextResponse } from 'next/server'
import { moteurActif } from '@/lib/fidelite/moteur'
import { ventesManquantes } from '@/lib/fidelite/veille'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'
import { isAuthorizedCron } from '@/lib/stock-alerts/core'

// GET /api/fidelite/veille : cron Vercel, 4 fois par jour (vercel.json). Dit dans
// un métachamp boutique si des ventes ne sont jamais arrivées (lib/fidelite/veille).
// Auth : « Authorization: Bearer <CRON_SECRET> », refus sans secret (fail closed).

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 30

export async function GET(req: Request) {
  if (!isAuthorizedCron(req.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (!moteurActif()) return NextResponse.json({ ok: true, actif: false })
  try {
    const { etat, verifiees, manquantes } = await ventesManquantes(getLoyaltyAdminClient())
    if (manquantes.length > 0) console.error('[fidelite/veille]', etat, manquantes.map((v) => v.vente).join(' '))
    return NextResponse.json({ ok: true, etat, verifiees, manquantes: manquantes.length })
  } catch (err) {
    console.error('[fidelite/veille]', err)
    return NextResponse.json({ error: 'failed' }, { status: 500 })
  }
}
