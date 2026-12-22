/**
 * POST /api/loyalty/staff/relier
 *
 * Caisse seulement : note l'e-mail du compte en ligne sur une cagnotte qui
 * existe déjà. À la prochaine connexion avec cet e-mail, le client retrouve sa
 * cagnotte (lib/loyalty/session). Ni le solde ni le code parrain ne changent.
 *
 * Body : { customerId, email }
 * 200 { ok } · 401 · 400 · 404 · 409 e-mail déjà sur une autre cagnotte
 */
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { getStaffFromRequest } from '@/lib/loyalty/staff-session'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const BodySchema = z.object({
  customerId: z.string().uuid(),
  email: z.string().trim().toLowerCase().email().max(254),
})

export async function POST(req: Request) {
  if (!(await getStaffFromRequest())) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  const parsed = BodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'invalid_body' }, { status: 400 })

  // Lien précédent retiré : c'est l'e-mail donné au comptoir qui fait foi. La
  // fiche Shopify de la cagnotte devient sa fiche de caisse : les achats en
  // boutique continuent de compter.
  const client = getLoyaltyAdminClient()
  const { data: avant, error: lecture } = await client.from('loyalty_customers').select('shopify_customer_id, shopify_caisse_id').eq('id', parsed.data.customerId).maybeSingle()
  if (lecture) {
    console.error('[staff/relier] lecture :', lecture.message)
    return NextResponse.json({ error: 'update_failed' }, { status: 500 })
  }
  if (!avant) return NextResponse.json({ error: 'customer_not_found' }, { status: 404 })
  const numero = avant.shopify_customer_id?.split('/').pop()
  const { data, error } = await client
    .from('loyalty_customers')
    .update({
      email: parsed.data.email,
      shopify_customer_id: null,
      ...(CAGNOTTE_OUVERTE ? { shopify_caisse_id: avant.shopify_caisse_id ?? (numero ? `gid://shopify/Customer/${numero}` : null), bon_max_cents: -1 } : {}),
    })
    .eq('id', parsed.data.customerId)
    .select('id')

  if (error?.code === '23505') return NextResponse.json({ error: 'email_used' }, { status: 409 })
  if (error) {
    console.error('[staff/relier] error:', error.message)
    return NextResponse.json({ error: 'update_failed' }, { status: 500 })
  }
  if (!data?.length) return NextResponse.json({ error: 'customer_not_found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
