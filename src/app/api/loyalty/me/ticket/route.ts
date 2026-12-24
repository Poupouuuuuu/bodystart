// Retrouver en ligne une cagnotte née en boutique. Le numéro est déjà connu :
// le client prouve que c'est le sien avec son dernier ticket (numéro et montant
// payé). Le site vérifie que la vente appartient à la fiche de cette cagnotte,
// puis relie les deux fiches Shopify. POST { phone, ticket, montant, accord }.
//
// Un refus ne dit jamais ce qui ne va pas (numéro, ticket ou montant). Essais
// limités par compte et par adresse IP, comme l'activation.
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { estApercu, refusApercu } from '@/lib/apercu'
import { rattraperSansBloquer } from '@/lib/fidelite/avant-activation'
import { synchroniserBons, synchroniserDiamant } from '@/lib/fidelite/bons'
import { cagnotteParTelephone } from '@/lib/fidelite/fiches'
import { adherer } from '@/lib/fidelite/moteur'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { numeroAutorise } from '@/lib/loyalty/limite-numero'
import { normalizeToE164, PREFIXE_FICHE } from '@/lib/loyalty/phone'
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

type Cagnotte = { id: string; phone: string; email: string | null; first_name: string; shopify_customer_id: string | null; shopify_caisse_id: string | null }
type Vente = { name: string; cancelledAt: string | null; totalPriceSet: { shopMoney: { amount: string } }; customer: { id: string } | null }

const reponse = (corps: object, status = 200) => NextResponse.json(corps, { status, headers: { 'Cache-Control': 'private, no-store' } })
const refus = () => reponse({ error: 'ticket_refused' }, 409)
const enCents = (euros: string) => Math.round(Number.parseFloat(euros.replace(',', '.')) * 100)
const gid = (id: string | null) => (id ? `gid://shopify/Customer/${id.split('/').pop()}` : null)

/** Fiche Shopify de la vente, si le ticket et le montant correspondent. */
async function ficheDuTicket(ticket: string, cents: number): Promise<string | null> {
  const nom = `#${ticket.replace('#', '')}`
  const { orders } = await shopifyAdminFetch<{ orders: { nodes: Vente[] } }>(
    'query Ticket($q: String!) { orders(first: 5, query: $q) { nodes { name cancelledAt totalPriceSet { shopMoney { amount } } customer { id } } } }',
    { q: `name:"${nom}"` }
  )
  const vente = orders.nodes.find((o) => o.name === nom && !o.cancelledAt)
  return vente && enCents(vente.totalPriceSet.shopMoney.amount) === cents ? (vente.customer?.id ?? null) : null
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
    const [cagnotte, fiche] = await Promise.all([
      cagnotteParTelephone<Cagnotte>(admin, e164, 'id, phone, email, first_name, shopify_customer_id, shopify_caisse_id'),
      ficheDuTicket(corps.data.ticket, enCents(corps.data.montant)),
    ])
    if (!cagnotte || !fiche) return refus()
    const compte = gid(cagnotte.shopify_customer_id)
    // La vente est celle de cette cagnotte, qui n'a pas déjà un autre compte en ligne.
    if (![compte, gid(cagnotte.shopify_caisse_id)].includes(fiche) || (compte && compte !== fiche)) return refus()

    const { error } = await admin
      .from('loyalty_customers')
      .update({
        shopify_customer_id: session.shopify.id,
        shopify_caisse_id: fiche,
        email: cagnotte.email ?? (session.shopify.email || null),
        first_name: cagnotte.first_name || session.shopify.firstName,
        ...(cagnotte.phone.startsWith(PREFIXE_FICHE) ? { phone: e164 } : {}),
        bon_max_cents: -1, // les étiquettes de bons partent aussi sur la nouvelle fiche
      })
      .eq('id', cagnotte.id)
    if (error?.code === '23505') return refus()
    if (error) throw new Error(error.message)
    await adherer(admin, cagnotte.id, 'site')
    await synchroniserBons(admin, [cagnotte.id])
    await synchroniserDiamant(admin, [cagnotte.id])
    // Commandes du site des 30 derniers jours, passées avant de relier ce compte.
    return reponse({ ok: true, commandesAjoutees: await rattraperSansBloquer(admin, session.shopify.id, cagnotte.id) })
  } catch (err) {
    console.error('[me/ticket]', err)
    return reponse({ error: 'indisponible' }, 500)
  }
}
