// POST { cartId, mode } : rattache le panier au client connecté et prépare son
// paiement (e-mail, adresse par défaut, onglet : lib/connexion-code/preremplir).
// Facultatif : sans cet appel, ou s'il échoue, le panier et le paiement marchent
// comme pour un visiteur. `mode` : onglet voulu (lib/retrait).
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { memeOrigine } from '@/lib/connexion-code/oauth'
import { preremplirPanier } from '@/lib/connexion-code/preremplir'
import { avecJeton } from '@/lib/connexion-code/session'
import { MODES_PAIEMENT } from '@/lib/retrait'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const Corps = z.object({ cartId: z.string().startsWith('gid://shopify/Cart/').max(300), mode: z.enum(MODES_PAIEMENT).optional() })

export async function POST(req: NextRequest) {
  if (!memeOrigine(req.headers)) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  const corps = Corps.safeParse(await req.json().catch(() => null))
  if (!corps.success) return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  try {
    const { cartId, mode } = corps.data
    const r = await avecJeton(async (jeton) => ({ cart: await preremplirPanier(jeton, cartId, mode) }))
    return r ? NextResponse.json(r) : NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  } catch (err) {
    console.warn('[compte/panier] non rattaché :', err)
    return NextResponse.json({ error: 'indisponible' }, { status: 503 })
  }
}
