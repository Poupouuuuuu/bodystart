// GET : le compte du client connecté (forme de lib/shopify/customer).
// PATCH { firstName, lastName } : les seuls champs que Shopify laisse changer.
import { createHash } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { compteFetch, lireCompte, messageErreurCompte, MODIFIER_NOM } from '@/lib/connexion-code/compte-shopify'
import { memeOrigine } from '@/lib/connexion-code/oauth'
import { avecJeton } from '@/lib/connexion-code/session'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const prive = { headers: { 'Cache-Control': 'private, no-store' } }
const nonConnecte = () => NextResponse.json({ error: 'unauthorized' }, { status: 401, ...prive })
const panne = (err: unknown) => {
  console.error('[compte/moi]', err)
  return NextResponse.json({ error: 'indisponible' }, { status: 503, ...prive })
}

export async function GET() {
  try {
    const compte = await avecJeton(async (jeton) => {
      const customer = await lireCompte(jeton)
      // Change avec le jeton et l'adresse par défaut : le panier est rattaché à nouveau (voir CartContext).
      return { customer, lien: createHash('sha256').update(jeton + JSON.stringify(customer.defaultAddress)).digest('hex').slice(0, 12) }
    })
    return compte ? NextResponse.json(compte, prive) : nonConnecte()
  } catch (err) {
    return panne(err)
  }
}

const Nom = z.object({ firstName: z.string().trim().max(80), lastName: z.string().trim().max(80) })

export async function PATCH(req: NextRequest) {
  if (!memeOrigine(req.headers)) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  const corps = Nom.safeParse(await req.json().catch(() => null))
  if (!corps.success) return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  try {
    const r = await avecJeton((jeton) =>
      compteFetch<{ customerUpdate: { userErrors: { code: string | null }[] } }>(jeton, MODIFIER_NOM, { input: corps.data })
    )
    return r ? NextResponse.json({ messages: r.customerUpdate.userErrors.map(messageErreurCompte) }, prive) : nonConnecte()
  } catch (err) {
    return panne(err)
  }
}
