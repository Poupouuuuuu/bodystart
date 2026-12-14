import { NextResponse } from 'next/server'
import { anonymiserInactifs, expirerCagnottes, moteurActif } from '@/lib/fidelite/moteur'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'
import { isAuthorizedCron } from '@/lib/stock-alerts/core'

// ============================================================
// GET /api/fidelite/quotidien : cron Vercel quotidien (vercel.json), 23 h 15 UTC
// (00 h 15 à Paris en hiver, juste après la fin de validité du 1er janvier).
// ============================================================
// 1. Expiration des lots de cagnotte arrivés à échéance (chaque opération le
//    fait aussi pour son client ; le cron tient les soldes affichés à jour).
// 2. Anonymisation des membres sans achat depuis 3 ans (durée annoncée dans le
//    texte de confidentialité de la carte).
//
// Ne fait rien tant que le moteur n'est pas activé (FIDELITE_MOTEUR=actif, au
// lancement de la carte), ni ailleurs qu'en production : un aperçu n'écrit
// jamais en base.
//
// Auth : « Authorization: Bearer <CRON_SECRET> », refus sans secret (fail closed).

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(req: Request) {
  if (!isAuthorizedCron(req.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (!moteurActif()) return NextResponse.json({ ok: true, actif: false })

  const supabase = getLoyaltyAdminClient()
  try {
    const expiration = await expirerCagnottes(supabase)
    const anonymisation = await anonymiserInactifs(supabase)
    return NextResponse.json({ ok: true, actif: true, expiration, anonymisation })
  } catch (err) {
    console.error('[fidelite/quotidien]', err)
    return NextResponse.json({ error: 'db' }, { status: 500 })
  }
}
