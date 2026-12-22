/**
 * Carte de fidélité BodyStart : remboursements et annulations d'une commande
 * pour le moteur de cagnotte du 31/10 (14/12/2026).
 *
 * Appelé par le webhook des commandes mises à jour (orders/updated, celui de
 * /api/loyalty/shopify-webhook-refund) seulement si moteurActif(). Le même
 * code lit aussi un payload orders/cancelled (même format : la commande
 * complète), si ce sujet est un jour abonné à la même route.
 *
 * Règle (Digital, 14/12) :
 *   - remboursement partiel : au prorata de la base des lignes remboursées
 *     (prix × quantité remboursée, après remises, hors cartes cadeaux, même
 *     lecture que base-commande.ts), avec la dette si la cagnotte gagnée a
 *     déjà été utilisée ;
 *   - annulation : tout est retiré, comme un remboursement total (référence
 *     « annulation-<commande> ») ;
 *   - commande annulée avant paiement : jamais créditée, donc inconnue du
 *     moteur, rien n'est débité ni écrit ;
 *   - un webhook rejoué ne débite pas deux fois : idempotence par l'id du
 *     remboursement, en base (loyalty_refunds_processed).
 *
 * Le site donne à la base la part des produits remboursée depuis le début de
 * la commande, remboursement par remboursement (fidelite_retour_cumul,
 * migration 00023) ; la base calcule ce qui reste à retirer sous le verrou
 * du client. Deux webhooks de la même commande traités en même temps ne
 * comptent donc jamais deux fois le même montant.
 *
 * Non pris en compte, et pourquoi :
 *   - remboursement sans ligne (geste commercial, frais de port) : la base
 *     de la cagnotte ne porte que sur les produits ;
 *   - la cagnotte utilisée est rendue au même prorata que les produits.
 *     La façon de l'utiliser au paiement dépend du point 3.3.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { synchroniserBons, synchroniserDiamant } from './bons'
import { netLigneCents, quantiteLigne, type CommandeShopify, type LigneCommandeShopify } from './base-commande'
import { retourCumule, type ResultatRetour } from './moteur'

type Id = number | string | null | undefined

export type LigneAvecId = LigneCommandeShopify & { id?: Id }

export type LigneRemboursementShopify = {
  line_item_id?: Id
  quantity?: number | null
  line_item?: LigneAvecId | null
}

export type RemboursementShopify = {
  id?: Id
  created_at?: string | null
  refund_line_items?: Array<LigneRemboursementShopify | null> | null
}

export type CommandeAvecRetours = Omit<CommandeShopify, 'line_items'> & {
  id?: Id
  cancelled_at?: string | null
  line_items?: Array<LigneAvecId | null> | null
  refunds?: Array<RemboursementShopify | null> | null
}

export type EtapeRetour = {
  refundRef: string
  /** Produits remboursés depuis le début de la commande, cette étape comprise. */
  produitsRembourseCumulCents: number
}

export type PlanRetours = {
  orderRef: string
  /** Produits de la commande, après remises, hors cartes cadeaux. */
  produitsCents: number
  /** Dans l'ordre : remboursements par date, puis l'annulation. */
  etapes: EtapeRetour[]
  /** Remboursements sans id (impossibles à dédoublonner), laissés de côté. */
  sansIdentifiant: number
}

function texteId(id: Id): string | null {
  if (id === null || id === undefined) return null
  const s = String(id).trim()
  return s.length > 0 ? s : null
}

function instant(d: string | null | undefined): number {
  const t = d ? Date.parse(d) : NaN
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t
}

/** Ids Shopify numériques comparés comme des nombres (au-delà de 2^53 compris). */
function comparerIds(a: string, b: string): number {
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) {
    return a.length !== b.length ? a.length - b.length : a < b ? -1 : a > b ? 1 : 0
  }
  return a < b ? -1 : a > b ? 1 : 0
}

/** Référence de l'étape d'annulation (une seule par commande). */
export function refAnnulation(orderRef: string): string {
  return `annulation-${orderRef}`
}

/**
 * Étapes de retour d'une commande (fonction pure). null sans id de commande.
 * Une commande sans remboursement ni annulation donne une liste vide.
 */
export function planRetours(commande: CommandeAvecRetours): PlanRetours | null {
  const orderRef = texteId(commande.id)
  if (!orderRef) return null

  const lignes = new Map<string, LigneAvecId>()
  let produitsCents = 0
  for (const ligne of commande.line_items ?? []) {
    if (!ligne) continue
    const id = texteId(ligne.id)
    if (id) lignes.set(id, ligne)
    if (ligne.gift_card !== true) produitsCents += netLigneCents(ligne).netCents
  }

  let sansIdentifiant = 0
  const remboursements: { ref: string; t: number; r: RemboursementShopify }[] = []
  for (const r of commande.refunds ?? []) {
    if (!r) continue
    const ref = texteId(r.id)
    if (!ref) {
      sansIdentifiant++
      continue
    }
    remboursements.push({ ref, t: instant(r.created_at), r })
  }
  remboursements.sort((a, b) => (a.t !== b.t ? a.t - b.t : comparerIds(a.ref, b.ref)))

  const etapes: EtapeRetour[] = []
  let cumul = 0
  for (const { ref, r } of remboursements) {
    for (const rl of r.refund_line_items ?? []) {
      if (!rl) continue
      const ligne = lignes.get(texteId(rl.line_item_id ?? rl.line_item?.id) ?? '') ?? rl.line_item
      if (!ligne || ligne.gift_card === true) continue
      const quantiteCommandee = quantiteLigne(ligne.quantity)
      if (quantiteCommandee === 0) continue
      const quantiteRemboursee = Math.min(quantiteLigne(rl.quantity), quantiteCommandee)
      cumul += (netLigneCents(ligne).netCents * quantiteRemboursee) / quantiteCommandee
    }
    etapes.push({ refundRef: ref, produitsRembourseCumulCents: Math.min(produitsCents, Math.round(cumul)) })
  }

  if (commande.cancelled_at) {
    etapes.push({ refundRef: refAnnulation(orderRef), produitsRembourseCumulCents: produitsCents })
  }

  return { orderRef, produitsCents, etapes, sansIdentifiant }
}

export type IssueRetours =
  | 'sans_commande'     // payload sans id de commande
  | 'rien_a_faire'      // ni remboursement ni annulation
  | 'deja_traite'       // toutes les étapes déjà passées
  | 'commande_inconnue' // commande jamais créditée (annulée avant paiement, client sans carte…)
  | 'traite'

export type ResultatRetours = {
  issue: IssueRetours
  orderRef: string | null
  etapes: Array<{ refundRef: string; resultat: ResultatRetour }>
  sansIdentifiant: number
}

/**
 * Passe au moteur les remboursements et l'annulation pas encore traités
 * d'une commande, dans l'ordre. Aucune écriture si rien n'est à faire (la
 * plupart des orders/updated : expédition, étiquette…).
 */
export async function traiterRetoursCommande(
  client: SupabaseClient,
  commande: CommandeAvecRetours
): Promise<ResultatRetours> {
  const plan = planRetours(commande)
  if (!plan) return { issue: 'sans_commande', orderRef: null, etapes: [], sansIdentifiant: 0 }
  const base = { orderRef: plan.orderRef, sansIdentifiant: plan.sansIdentifiant }
  if (plan.etapes.length === 0) return { issue: 'rien_a_faire', etapes: [], ...base }

  const { data, error } = await client
    .from('loyalty_refunds_processed')
    .select('refund_ref')
    .in('refund_ref', plan.etapes.map((e) => e.refundRef))
  if (error) throw new Error(`[retours] loyalty_refunds_processed : ${error.message}`)
  const dejaVus = new Set(((data ?? []) as { refund_ref: string }[]).map((l) => l.refund_ref))
  const aFaire = plan.etapes.filter((e) => !dejaVus.has(e.refundRef))
  if (aFaire.length === 0) return { issue: 'deja_traite', etapes: [], ...base }

  const etapes: ResultatRetours['etapes'] = []
  for (const e of aFaire) {
    const resultat = await retourCumule(client, {
      refundRef: e.refundRef,
      orderRef: plan.orderRef,
      produitsRembourseCumulCents: e.produitsRembourseCumulCents,
      produitsCommandeCents: plan.produitsCents,
    })
    if (!resultat.traite && resultat.raison === 'commande_inconnue') {
      return { issue: 'commande_inconnue', etapes: [], ...base }
    }
    etapes.push({ refundRef: e.refundRef, resultat })
  }
  const { data: lots, error: e } = await client.from('loyalty_lots').select('customer_id').eq('order_ref', plan.orderRef)
  const { data: bons, error: e2 } = await client.from('loyalty_order_spends').select('customer_id').eq('order_ref', plan.orderRef)
  if (e ?? e2) console.error('[retours] étiquettes non relues :', (e ?? e2)!.message)
  const membres = [...(lots ?? []), ...(bons ?? [])].map((l) => (l as { customer_id: string }).customer_id)
  await synchroniserBons(client, membres)
  await synchroniserDiamant(client, membres)
  return { issue: 'traite', etapes, ...base }
}
