// Retrouver en ligne une cagnotte née en boutique. Le numéro est déjà connu :
// le client prouve que c'est le sien avec son dernier ticket (numéro et montant
// payé). Le site vérifie que la vente appartient à la fiche de cette cagnotte,
// ou que c'est l'achat qui l'a ouverte sur /caisse (une telle vente n'a pas de
// client dans Shopify), puis relie les deux fiches Shopify.
// POST { phone, ticket, montant, accord }.
//
// Un refus ne dit jamais ce qui ne va pas (numéro, ticket ou montant). Essais
// limités par compte et par adresse IP, comme l'activation.
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { estApercu, refusApercu } from '@/lib/apercu'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { cagnotteARelier, ficheParVenteCaisse, gidClient, relierAuCompte } from '@/lib/fidelite/retrouver'
import { numeroAutorise } from '@/lib/loyalty/limite-numero'
import { normalizeToE164 } from '@/lib/loyalty/phone'
import { resolveLoyaltyForSession } from '@/lib/loyalty/session'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'
import { shopifyAdminFetch } from '@/lib/shopify/client'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const Corps = z.object({
  phone: z.string().min(5).max(32),
  ticket: z.string().trim().regex(/^#?\d{1,9}$/),
  montant: z.string().trim().regex(/^\d{1,5}([.,]\d{1,2})?\s?€?$/),
  accord: z.literal(true),
})

type Vente = { id: string; name: string; cancelledAt: string | null; totalPriceSet: { shopMoney: { amount: string } }; customer: { id: string } | null }

const reponse = (corps: object, status = 200) => NextResponse.json(corps, { status, headers: { 'Cache-Control': 'private, no-store' } })
const refus = () => reponse({ error: 'ticket_refused' }, 409)
const enCents = (euros: string) => Math.round(Number.parseFloat(euros.replace(',', '.')) * 100)

/** La vente, si le ticket et le montant correspondent. */
async function venteDuTicket(ticket: string, cents: number): Promise<Vente | null> {
  const nom = `#${ticket.replace('#', '')}`
  const { orders } = await shopifyAdminFetch<{ orders: { nodes: Vente[] } }>(
    'query Ticket($q: String!) { orders(first: 5, query: $q) { nodes { id name cancelledAt totalPriceSet { shopMoney { amount } } customer { id } } } }',
    { q: `name:"${nom}"` }
  )
  const vente = orders.nodes.find((o) => o.name === nom && !o.cancelledAt)
  return vente && enCents(vente.totalPriceSet.shopMoney.amount) === cents ? vente : null
}

export async function POST(req: NextRequest) {
  if (estApercu()) return refusApercu()
  if (!CAGNOTTE_OUVERTE) return reponse({ error: 'fermee' }, 404)
  const session = await resolveLoyaltyForSession()
  if (session.state === 'logged_out') return reponse({ error: 'unauthorized' }, 401)
  if (session.state === 'enrolled') return reponse({ error: 'already_enrolled' }, 409)
  if (!(await numeroAutorise(req, session.shopify.id))) return reponse({ error: 'rate_limited' }, 429)

  const corps = Corps.safeParse(await req.json().catch(() => null))
  if (!corps.success) return reponse({ error: 'ticket_invalide' }, 400)
  const e164 = normalizeToE164(corps.data.phone)
  if (!e164) return reponse({ error: 'invalid_phone' }, 400)

  try {
    const admin = getLoyaltyAdminClient()
    const [cagnotte, vente] = await Promise.all([cagnotteARelier(admin, e164), venteDuTicket(corps.data.ticket, enCents(corps.data.montant))])
    if (!cagnotte || !vente) return refus()
    const fiche = vente.customer?.id ?? (await ficheParVenteCaisse(cagnotte, session.shopify, vente.id.split('/').pop()!))
    if (!fiche) return refus()
    const compte = gidClient(cagnotte.shopify_customer_id)
    // La vente est celle de cette cagnotte, qui n'a pas déjà un autre compte en ligne.
    if (![compte, gidClient(cagnotte.shopify_caisse_id)].includes(fiche) || (compte && compte !== fiche)) return refus()

    const commandesAjoutees = await relierAuCompte(admin, cagnotte, session.shopify, fiche, e164)
    return commandesAjoutees === null ? refus() : reponse({ ok: true, commandesAjoutees })
  } catch (err) {
    console.error('[me/ticket]', err)
    return reponse({ error: 'indisponible' }, 500)
  }
}
