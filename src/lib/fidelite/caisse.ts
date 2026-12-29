// Page /caisse (QR au comptoir, 23/12/2026) : la boutique n'imprime pas de
// ticket. Le client qui vient de payer donne son prénom, son mobile et le
// montant ; le site retrouve la vente et la crédite avec le moteur de la caisse
// (traiterCommandePayee) : mêmes calculs, mêmes remboursements. Côté serveur.
//
//   - Ventes en caisse des 30 dernières minutes, payées, sans client, de ce
//     montant exact. Plusieurs : la plus récente d'abord. Aucune : on attend un
//     peu, le client est parfois plus rapide que la caisse.
//   - Une vente ne compte qu'une fois : la base refuse une référence déjà vue,
//     même si l'équipe ajoute ensuite le client à la vente dans Shopify.
//   - Le numéro n'est pas vérifié : la réponse ne dit jamais s'il est connu.
//   - L'e-mail (facultatif) ne sert pas ici : rien n'est cherché ni rattaché
//     avec. Voir ouverture-caisse et retrouver.
//
// Pour fermer la page seule, sans toucher à la cagnotte : métachamp boutique
// `bodystart.caisse_coupee` = oui (non, ou vide : ouverte).
import type { SupabaseClient } from '@supabase/supabase-js'
import { createLoyaltyCustomer } from '@/lib/loyalty/upsert-customer'
import { shopifyAdminFetch } from '@/lib/shopify/client'
import { traiterCommandePayee, type CommandePayee } from './commande-payee'
import { cagnotteParTelephone, ficheParTelephone } from './fiches'
import { bonDuCode } from './regles'

export const FENETRE_MINUTES = 30
/** L'équipe encaisse sur le terminal de la banque, puis valide la vente : 15 secondes d'attente en tout. */
const PAUSES_MS = [3000, 3000, 3000, 3000, 3000]

type Argent = { shopMoney: { amount: string } }
type Vente = {
  id: string
  name: string
  sourceName: string | null
  processedAt: string
  cancelledAt: string | null
  test: boolean
  displayFinancialStatus: string | null
  discountCodes: string[]
  customer: { id: string } | null
  totalPriceSet: Argent
}
type Detail = {
  subtotalPriceSet: Argent | null
  paymentGatewayNames: string[]
  lineItems: { nodes: { quantity: number; isGiftCard: boolean; originalUnitPriceSet: Argent; discountAllocations: { allocatedAmountSet: Argent }[] }[] }
}
type Cagnotte = { id: string; shopify_customer_id: string | null; shopify_caisse_id: string | null }

export type Ajout =
  /** `numero` : celui du ticket (#2434). `ouverte` : la cagnotte que cet envoi vient d'ouvrir, sinon null. */
  | { issue: 'ajoute'; commande: string; numero: string; gainCents: number; bonusCents: number; ventesPossibles: number; ouverte: string | null }
  | { issue: 'coupee' | 'introuvable' | 'deja' | 'limite' | 'numero_refuse' }

export const enCents = (euros: string) => Math.round(Number.parseFloat(euros.replace(',', '.')) * 100)
const ref = (gid: string) => gid.split('/').pop()!
const estCoupee = (valeur: string | null | undefined) => valeur?.trim().toLowerCase() === 'oui'

export async function caisseCoupee(): Promise<boolean> {
  const { shop } = await shopifyAdminFetch<{ shop: { metafield: { value: string } | null } }>(
    'query CaisseCoupee { shop { metafield(namespace: "bodystart", key: "caisse_coupee") { value } } }'
  )
  return estCoupee(shop.metafield?.value)
}

/** Dernières commandes, sans filtre de recherche : l'index de recherche Shopify a du retard, pas cette liste. */
const VENTES = `query VentesCaisse {
  shop { metafield(namespace: "bodystart", key: "caisse_coupee") { value } }
  orders(first: 40, sortKey: CREATED_AT, reverse: true) {
    nodes { id name sourceName processedAt cancelledAt test displayFinancialStatus discountCodes customer { id } totalPriceSet { shopMoney { amount } } }
  }
}`

const DETAIL = `query DetailVenteCaisse($id: ID!) {
  order(id: $id) {
    subtotalPriceSet { shopMoney { amount } }
    paymentGatewayNames
    lineItems(first: 100) {
      nodes { quantity isGiftCard originalUnitPriceSet { shopMoney { amount } } discountAllocations { allocatedAmountSet { shopMoney { amount } } } }
    }
  }
}`

/** La vente au format de l'alerte Shopify « commande payée », celui que lit le moteur. */
async function commandeDe(v: Vente): Promise<CommandePayee> {
  const { order } = await shopifyAdminFetch<{ order: Detail | null }>(DETAIL, { id: v.id })
  if (!order) throw new Error(`[caisse] vente introuvable : ${v.id}`)
  return {
    id: ref(v.id),
    source_name: 'pos',
    processed_at: v.processedAt,
    subtotal_price: order.subtotalPriceSet?.shopMoney.amount ?? null,
    payment_gateway_names: order.paymentGatewayNames,
    discount_codes: v.discountCodes.map((code) => ({ code })),
    customer: null,
    line_items: order.lineItems.nodes.map((l) => ({
      quantity: l.quantity,
      gift_card: l.isGiftCard,
      price: l.originalUnitPriceSet.shopMoney.amount,
      discount_allocations: l.discountAllocations.map((d) => ({ amount: d.allocatedAmountSet.shopMoney.amount })),
    })),
  }
}

/** Fiche Shopify au prénom et au mobile donnés, sans accord publicitaire : la caisse la retrouve par le numéro. */
async function creerFiche(prenom: string, e164: string): Promise<{ gid: string | null; neuve: boolean }> {
  const { customerCreate: r } = await shopifyAdminFetch<{ customerCreate: { customer: { id: string } | null; userErrors: { message: string }[] } }>(
    'mutation FicheCaisse($input: CustomerInput!) { customerCreate(input: $input) { customer { id } userErrors { message } } }',
    { input: { firstName: prenom, phone: e164 } }
  )
  // Refus : la fiche vient d'être créée (double envoi), ou Shopify n'accepte pas ce numéro.
  return r.customer ? { gid: r.customer.id, neuve: true } : { gid: await ficheParTelephone(e164), neuve: false }
}

/**
 * La cagnotte de ce numéro, créée au besoin. Un membre connu garde son nom et ses liens.
 * `ouverte` : ni la cagnotte ni la fiche Shopify n'existaient avant cet envoi.
 */
async function membreDe(client: SupabaseClient, connue: Cagnotte | null, prenom: string, e164: string): Promise<{ id: string; ouverte: boolean } | null> {
  if (connue?.shopify_customer_id || connue?.shopify_caisse_id) return { id: connue.id, ouverte: false }
  const deja = await ficheParTelephone(e164)
  const { gid, neuve } = deja ? { gid: deja, neuve: false } : await creerFiche(prenom, e164)
  if (!connue) {
    if (!gid) return null
    const nouveau = await createLoyaltyCustomer(client, { phone: e164, firstName: prenom, shopifyCustomerId: gid, source: 'in_store' })
    return nouveau && { id: nouveau.id, ouverte: neuve }
  }
  if (gid) {
    // Ancien membre sans fiche Shopify : relié, pour que la caisse voie ses bons.
    const { error } = await client.from('loyalty_customers').update({ shopify_caisse_id: gid, bon_max_cents: -1 }).eq('id', connue.id).is('shopify_caisse_id', null)
    if (error && error.code !== '23505') throw new Error(`[caisse] rattachement : ${error.message}`)
  }
  return { id: connue.id, ouverte: false }
}

type Recherche = { issue: 'coupee' | 'introuvable' | 'deja' } | { issue: 'trouvee'; libres: Vente[]; connue: Cagnotte | null }

async function chercher(client: SupabaseClient, e: { e164: string; cents: number }, maintenant: Date): Promise<Recherche> {
  const { shop, orders } = await shopifyAdminFetch<{ shop: { metafield: { value: string } | null }; orders: { nodes: Vente[] } }>(VENTES)
  if (estCoupee(shop.metafield?.value)) return { issue: 'coupee' }

  const depuis = maintenant.getTime() - FENETRE_MINUTES * 60_000
  const ventes = orders.nodes
    .filter(
      (v) =>
        v.sourceName === 'pos' && !v.test && !v.cancelledAt && v.displayFinancialStatus === 'PAID' && Date.parse(v.processedAt) >= depuis &&
        e.cents > 0 && enCents(v.totalPriceSet.shopMoney.amount) === e.cents
    )
    .sort((a, b) => Date.parse(b.processedAt) - Date.parse(a.processedAt))
  if (ventes.length === 0) return { issue: 'introuvable' }

  const { data, error } = await client.from('loyalty_order_outcomes').select('order_ref, outcome, customer_id').in('order_ref', ventes.map((v) => ref(v.id)))
  if (error) throw new Error(`[caisse] suivi des ventes : ${error.message}`)
  const suivi = (data ?? []) as { order_ref: string; outcome: string; customer_id: string | null }[]

  // Double envoi, ou numéro déjà donné en caisse : rien de plus.
  const connue = await cagnotteParTelephone<Cagnotte>(client, e.e164, 'id, shopify_customer_id, shopify_caisse_id')
  if (connue && suivi.some((s) => s.customer_id === connue.id)) return { issue: 'deja' }

  const prises = new Set(suivi.filter((s) => s.outcome !== 'pos_no_customer').map((s) => s.order_ref))
  // Un bon ne sert qu'avec un client : une telle vente se règle au comptoir.
  const libres = ventes.filter((v) => !v.customer && !prises.has(ref(v.id)) && !v.discountCodes.some((c) => bonDuCode(c)))
  return libres.length ? { issue: 'trouvee', libres, connue } : { issue: 'introuvable' }
}

/** `permis` : ce numéro peut encore ajouter un achat aujourd'hui (caisse-limites). Lu après « déjà ajouté », pour qu'un double envoi garde la bonne réponse. */
export async function ajouterAchat(
  client: SupabaseClient,
  e: { prenom: string; e164: string; cents: number },
  { permis = true, maintenant = new Date(), pauses = PAUSES_MS }: { permis?: boolean; maintenant?: Date; pauses?: readonly number[] } = {}
): Promise<Ajout> {
  let r = await chercher(client, e, maintenant)
  for (const pause of pauses) {
    if (r.issue !== 'introuvable') break
    await new Promise((suite) => setTimeout(suite, pause))
    r = await chercher(client, e, maintenant)
  }
  if (r.issue !== 'trouvee') return { issue: r.issue }
  if (!permis) return { issue: 'limite' }

  const { libres, connue } = r
  const membre = await membreDe(client, connue, e.prenom, e.e164)
  if (!membre) return { issue: 'numero_refuse' }
  for (const v of libres) {
    const c = await traiterCommandePayee(client, await commandeDe(v), undefined, false, true, membre.id)
    if (c.issue === 'credite') {
      return {
        issue: 'ajoute', commande: c.orderRef, numero: v.name, gainCents: c.gainCents ?? 0, bonusCents: c.bonusCents,
        ventesPossibles: libres.length, ouverte: membre.ouverte ? membre.id : null,
      }
    }
    // Prise à l'instant par quelqu'un d'autre : la suivante au même montant.
    if (c.issue !== 'deja_traite') break
  }
  return { issue: 'introuvable' }
}
