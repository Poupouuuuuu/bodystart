// Commandes du site payées avant l'activation de la cagnotte (24/12/2026) : un
// client qui commande sans compte n'est pas crédité (CGV 13.1). S'il active sa
// cagnotte dans les 30 jours, ses commandes sont ajoutées, aux règles actuelles
// (3 € pour le premier achat), sans bonus de parrainage. Côté serveur.
//
// Seulement les commandes que le moteur a vues passer sans cagnotte
// (`unknown_customer`, donc après l'ouverture du 23/12/2026) et qui sont au
// compte Shopify connecté. Rejouable : une vente créditée ne l'est jamais deux fois.
import type { SupabaseClient } from '@supabase/supabase-js'
import { shopifyAdminFetch } from '@/lib/shopify/client'
import { RATTRAPAGE_JOURS, traiterCommandePayee, type CommandePayee } from './commande-payee'
import { noterAlerte, texteErreur } from './journal'
import { traiterRetoursCommande, type CommandeAvecRetours } from './retours-commande'

type Argent = { shopMoney: { amount: string } }
type Resume = {
  id: string
  sourceName: string | null
  processedAt: string
  cancelledAt: string | null
  test: boolean
  displayFinancialStatus: string | null
  customer: { id: string } | null
}
type Detail = {
  subtotalPriceSet: Argent | null
  paymentGatewayNames: string[]
  discountCodes: string[]
  lineItems: { nodes: { id: string; quantity: number; isGiftCard: boolean; originalUnitPriceSet: Argent; discountAllocations: { allocatedAmountSet: Argent }[] }[] }
  refunds: { id: string; createdAt: string | null; refundLineItems: { nodes: { quantity: number; lineItem: { id: string } }[] } }[]
}

const COMMANDES = `query CommandesDuCompte($q: String!) {
  orders(first: 50, query: $q, sortKey: CREATED_AT) {
    nodes { id sourceName processedAt cancelledAt test displayFinancialStatus customer { id } }
  }
}`

const DETAIL = `query DetailCommandeDuCompte($id: ID!) {
  order(id: $id) {
    subtotalPriceSet { shopMoney { amount } }
    paymentGatewayNames
    discountCodes
    lineItems(first: 100) {
      nodes { id quantity isGiftCard originalUnitPriceSet { shopMoney { amount } } discountAllocations { allocatedAmountSet { shopMoney { amount } } } }
    }
    refunds(first: 20) { id createdAt refundLineItems(first: 50) { nodes { quantity lineItem { id } } } }
  }
}`

const PAYEES = new Set(['PAID', 'PARTIALLY_REFUNDED'])
const ref = (gid: string) => gid.split('/').pop()!

/** La commande au format des alertes Shopify, celui que lit le moteur, remboursements compris. */
async function lireCommande(c: Resume): Promise<CommandePayee & CommandeAvecRetours> {
  const { order } = await shopifyAdminFetch<{ order: Detail | null }>(DETAIL, { id: c.id })
  if (!order) throw new Error(`[activation] commande introuvable : ${c.id}`)
  return {
    id: ref(c.id),
    source_name: c.sourceName ?? 'web',
    processed_at: c.processedAt,
    subtotal_price: order.subtotalPriceSet?.shopMoney.amount ?? null,
    payment_gateway_names: order.paymentGatewayNames,
    discount_codes: order.discountCodes.map((code) => ({ code })),
    customer: null,
    line_items: order.lineItems.nodes.map((l) => ({
      id: ref(l.id),
      quantity: l.quantity,
      gift_card: l.isGiftCard,
      price: l.originalUnitPriceSet.shopMoney.amount,
      discount_allocations: l.discountAllocations.map((d) => ({ amount: d.allocatedAmountSet.shopMoney.amount })),
    })),
    refunds: order.refunds.map((r) => ({
      id: ref(r.id),
      created_at: r.createdAt,
      refund_line_items: r.refundLineItems.nodes.map((l) => ({ line_item_id: ref(l.lineItem.id), quantity: l.quantity })),
    })),
  }
}

/** Crédite à `membre` les commandes du site de son compte Shopify (`compte`), de la plus ancienne à la plus récente. Rend leur nombre. */
export async function rattraperAvantActivation(client: SupabaseClient, compte: string, membre: string, maintenant = new Date()): Promise<number> {
  const depuis = new Date(maintenant.getTime() - RATTRAPAGE_JOURS * 864e5)
  const { orders } = await shopifyAdminFetch<{ orders: { nodes: Resume[] } }>(COMMANDES, { q: `customer_id:${ref(compte)} created_at:>='${depuis.toISOString()}'` })
  const commandes = orders.nodes
    .filter(
      (c) =>
        c.customer?.id === compte && c.sourceName !== 'pos' && !c.test && !c.cancelledAt &&
        PAYEES.has(c.displayFinancialStatus ?? '') && Date.parse(c.processedAt) >= depuis.getTime()
    )
    .sort((a, b) => Date.parse(a.processedAt) - Date.parse(b.processedAt))
  if (commandes.length === 0) return 0

  const { data, error } = await client
    .from('loyalty_order_outcomes')
    .select('order_ref')
    .eq('outcome', 'unknown_customer')
    .eq('channel', 'online')
    .in('order_ref', commandes.map((c) => ref(c.id)))
  if (error) throw new Error(`[activation] suivi des commandes : ${error.message}`)
  const aCrediter = new Set(((data ?? []) as { order_ref: string }[]).map((l) => l.order_ref))

  let ajoutees = 0
  const vues: { commande: string; issue: string }[] = []
  for (const c of commandes.filter((x) => aCrediter.has(ref(x.id)))) {
    const commande = await lireCommande(c)
    const r = await traiterCommandePayee(client, commande, undefined, false, true, membre, true)
    vues.push({ commande: r.orderRef, issue: r.issue })
    if (r.issue !== 'credite') continue
    // Déjà remboursée en partie : le retour est repris comme s'il venait d'arriver.
    await traiterRetoursCommande(client, commande)
    ajoutees++
  }
  // Une seule ligne par activation : deux écritures en même temps s'effaceraient.
  if (vues.length > 0) noterAlerte('maj', { commande: vues.map((v) => v.commande).join(' '), resultat: `à l’activation : ${vues.map((v) => v.issue).join(', ')}` })
  return ajoutees
}

/** Pour les routes d'activation : un échec est noté et ne bloque jamais l'activation. */
export async function rattraperSansBloquer(client: SupabaseClient, compte: string, membre: string): Promise<number> {
  try {
    return await rattraperAvantActivation(client, compte, membre)
  } catch (err) {
    noterAlerte('maj', { resultat: `à l’activation, ${texteErreur(err)}` })
    console.error('[activation] commandes récentes non ajoutées :', err)
    return 0
  }
}
