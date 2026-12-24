// POST { cartId } : rattache le panier au client connecté (e-mail et adresses
// déjà là au paiement). Facultatif : sans cet appel, ou s'il échoue, le panier
// et le paiement marchent comme pour un visiteur. `mode` : retrait ou livraison
// coché d'avance au paiement (lib/livraison-paiement).
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { lireIdentite } from '@/lib/connexion-code/compte-shopify'
import { memeOrigine } from '@/lib/connexion-code/oauth'
import { avecJeton } from '@/lib/connexion-code/session'
import { updateCartBuyerIdentity } from '@/lib/shopify'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const Corps = z.object({ cartId: z.string().startsWith('gid://shopify/Cart/').max(300), mode: z.enum(['PICK_UP', 'SHIPPING']).optional() })

export async function POST(req: NextRequest) {
  if (!memeOrigine(req.headers)) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  const corps = Corps.safeParse(await req.json().catch(() => null))
  if (!corps.success) return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  try {
    const r = await avecJeton(async (jeton) => {
      const { email } = await lireIdentite(jeton)
      const { cartId, mode } = corps.data
      return {
        cart: await updateCartBuyerIdentity(cartId, {
          customerAccessToken: jeton,
          ...(email ? { email } : {}),
          ...(mode ? { preferences: { delivery: { deliveryMethod: [mode] } } } : {}),
        }),
      }
    })
    return r ? NextResponse.json(r) : NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  } catch (err) {
    console.warn('[compte/panier] non rattaché :', err)
    return NextResponse.json({ error: 'indisponible' }, { status: 503 })
  }
}
