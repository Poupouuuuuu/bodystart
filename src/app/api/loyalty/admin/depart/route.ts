// Départ du programme, demandé par le client en caisse ou par e-mail (CGV
// 13.10). Équipe seulement. GET ?telephone= : qui part et ce qu'il perd, pour
// confirmer. POST { telephone } : efface tout de suite.
import { NextRequest, NextResponse } from 'next/server'
import { retirerBons } from '@/lib/fidelite/bons'
import { cagnotteParTelephone } from '@/lib/fidelite/fiches'
import { quitter } from '@/lib/fidelite/moteur'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { estApercu, refusApercu } from '@/lib/apercu'
import { requireAdmin } from '@/lib/loyalty/admin'
import { normalizeToE164 } from '@/lib/loyalty/phone'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import { estPartenaire } from '@/lib/partenaires/programme'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const refus = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'private, no-store' } })

async function trouver(brut: unknown) {
  const telephone = typeof brut === 'string' ? normalizeToE164(brut) : null
  if (!telephone) return null
  return cagnotteParTelephone<{ id: string; first_name: string; loyalty_balance_cents: number; shopify_customer_id: string | null; shopify_caisse_id: string | null }>(
    getLoyaltyAdminClient(),
    telephone,
    'id, first_name, loyalty_balance_cents, shopify_customer_id, shopify_caisse_id'
  )
}

async function garde(): Promise<NextResponse | null> {
  const acces = await requireAdmin()
  if (!acces.ok) return refus(acces.status === 401 ? 'unauthorized' : 'forbidden', acces.status)
  return CAGNOTTE_OUVERTE ? null : refus('fermee', 404)
}

export async function GET(req: NextRequest) {
  const non = await garde()
  if (non) return non
  try {
    const c = await trouver(req.nextUrl.searchParams.get('telephone'))
    return c
      ? NextResponse.json({ prenom: c.first_name, soldeCents: c.loyalty_balance_cents }, { headers: { 'Cache-Control': 'private, no-store' } })
      : refus('introuvable', 404)
  } catch (err) {
    console.error('[admin/depart]', err)
    return refus('indisponible', 500)
  }
}

export async function POST(req: NextRequest) {
  if (estApercu()) return refusApercu()
  const non = await garde()
  if (non) return non
  const corps = (await req.json().catch(() => null)) as { telephone?: unknown } | null
  try {
    const c = await trouver(corps?.telephone)
    if (!c) return refus('introuvable', 404)
    // Un partenaire garde sa commission (accord, article 5) : on arrête d'abord son code.
    if (PARTENAIRES_OUVERTS && (await estPartenaire(getLoyaltyAdminClient(), c.id))) return refus('partenaire', 409)
    // Les bons d'abord : après l'effacement, plus rien ne mène à ses fiches Shopify.
    await retirerBons([c.shopify_customer_id, c.shopify_caisse_id])
    const r = await quitter(getLoyaltyAdminClient(), c.id)
    return NextResponse.json({ ok: true, perduCents: r.perdu_cents })
  } catch (err) {
    console.error('[admin/depart]', err)
    return refus('indisponible', 500)
  }
}
