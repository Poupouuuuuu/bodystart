// POST { cartId? } : ferme la session ici, détache le panier (l'appareil peut
// servir à quelqu'un d'autre) et rend l'adresse qui ferme celle de Shopify.
import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { adresseDeconnexion, memeOrigine, origineDe } from '@/lib/connexion-code/oauth'
import { effacerSession, jetonIdentite } from '@/lib/connexion-code/session'
import { updateCartBuyerIdentity } from '@/lib/shopify'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const origine = origineDe(req.headers)
  if (!origine || !memeOrigine(req.headers)) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  const c = await cookies()
  const identite = jetonIdentite(c)
  effacerSession(c)
  const cartId = ((await req.json().catch(() => null)) as { cartId?: unknown } | null)?.cartId
  if (identite && typeof cartId === 'string' && cartId.startsWith('gid://shopify/Cart/')) {
    await updateCartBuyerIdentity(cartId, { customerAccessToken: null, email: null }).catch((err) =>
      console.warn('[compte/deconnexion] panier non détaché :', err)
    )
  }
  return NextResponse.json({ url: identite ? adresseDeconnexion(identite, origine) : '/' })
}
