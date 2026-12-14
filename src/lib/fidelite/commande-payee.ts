/**
 * Carte de fidélité : commande Shopify payée (webhook orders/paid) → cagnotte
 * du moteur du 31/10 (14/12/2026).
 *
 * Appelé par /api/loyalty/shopify-webhook SEULEMENT si moteurActif() (production
 * et FIDELITE_MOTEUR=actif). Moteur coupé, le webhook fait exactement ce qu'il
 * fait aujourd'hui (finalize_order_loyalty) et ce fichier n'est pas appelé.
 *
 * Étapes :
 *   1. Canal : vente Shopify POS → en boutique, sinon en ligne.
 *   2. En boutique, la carte doit être présentée au paiement (projet de CGV
 *      12.2) : sans client rattaché à la vente, rien n'est crédité, et
 *      c'est tracé (compteur des tickets sans client).
 *   3. Client : par téléphone (même ordre qu'aujourd'hui), sinon par l'id
 *      client Shopify. Pas d'inscription automatique : sans fiche ni carte,
 *      rien n'est crédité (tracé).
 *   4. Base (base-commande.ts) ; transactions lues seulement si la commande
 *      a été payée en carte cadeau.
 *   5. Crédit (crediterAchat) avec le code parrain et les codes de réduction
 *      appliqués (ancien code BS- : voir 00021).
 *   6. Issue écrite dans loyalty_order_outcomes (00022), 1re issue gardée.
 *
 * Idempotence : Shopify rejoue ses webhooks. Un même order id ne crédite
 * qu'une fois grâce à la contrainte unique loyalty_purchases.order_ref et au
 * « on conflict do nothing » de fidelite_crediter_achat, en base.
 *
 * Une erreur (base, Shopify) remonte : le webhook répond 500 et Shopify
 * réessaie ; le crédit déjà fait n'est pas refait.
 *
 * Pas encore traité ici, à faire juste après et avant tout lancement :
 * annulations (orders/cancelled) et remboursements (refunds/create), qui
 * appelleront retourAchat (fidelite_retour).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { extractPhoneE164, type ShopifyOrderPayload } from '@/lib/loyalty/parse-shopify-order'
import { baseDeCagnotte, payeeEnCarteCadeau, type CommandeShopify, type TransactionShopify } from './base-commande'
import { crediterAchat, ErreurCagnotte, type Canal } from './moteur'
import { lireTransactionsCommande } from './transactions-commande'

export type CommandePayee = ShopifyOrderPayload &
  CommandeShopify & {
    source_name?: string | null
    processed_at?: string | null
    created_at?: string | null
  }

export type IssueCommande =
  | 'credite'
  | 'deja_traite'
  | 'caisse_sans_client'
  | 'client_inconnu'
  | 'sans_carte'
  | 'carte_bloquee'
  | 'client_anonymise'

export type ResultatCommande = {
  issue: IssueCommande
  orderRef: string
  canal: Canal
  customerId: string | null
  baseCents: number | null
  gainCents: number | null
}

/** Valeur de loyalty_order_outcomes.outcome pour chaque issue tracée. */
const ISSUE_EN_BASE: Record<Exclude<IssueCommande, 'deja_traite'>, string> = {
  credite: 'credited',
  caisse_sans_client: 'pos_no_customer',
  client_inconnu: 'unknown_customer',
  sans_carte: 'no_card',
  carte_bloquee: 'card_blocked',
  client_anonymise: 'anonymized',
}

const CODE_PARRAIN = /^BS-[A-Z0-9]{5}$/i

export type Dependances = {
  lireTransactions: (orderId: string) => Promise<TransactionShopify[]>
}

function instantDeVente(c: CommandePayee): Date {
  for (const v of [c.processed_at, c.created_at]) {
    const t = v ? Date.parse(v) : NaN
    if (Number.isFinite(t)) return new Date(t)
  }
  return new Date()
}

async function trouverClient(client: SupabaseClient, c: CommandePayee): Promise<string | null> {
  const telephone = extractPhoneE164(c)
  if (telephone) {
    const { data, error } = await client.from('loyalty_customers').select('id').eq('phone', telephone).maybeSingle()
    if (error) throw new Error(`Recherche du client par téléphone : ${error.message}`)
    if (data) return (data as { id: string }).id
  }
  const idShopify = c.customer?.id
  if (idShopify !== null && idShopify !== undefined && String(idShopify).trim() !== '') {
    const brut = String(idShopify).trim()
    const numero = brut.replace(/^gid:\/\/shopify\/Customer\//, '')
    const { data, error } = await client
      .from('loyalty_customers')
      .select('id')
      .in('shopify_customer_id', [numero, `gid://shopify/Customer/${numero}`])
      .limit(1)
      .maybeSingle()
    if (error) throw new Error(`Recherche du client par id Shopify : ${error.message}`)
    if (data) return (data as { id: string }).id
  }
  return null
}

async function tracer(client: SupabaseClient, r: ResultatCommande): Promise<void> {
  if (r.issue === 'deja_traite') return
  const { error } = await client.from('loyalty_order_outcomes').upsert(
    {
      order_ref: r.orderRef,
      channel: r.canal,
      outcome: ISSUE_EN_BASE[r.issue],
      customer_id: r.customerId,
      base_cents: r.baseCents,
      earned_cents: r.gainCents,
    },
    { onConflict: 'order_ref', ignoreDuplicates: true }
  )
  if (error) throw new Error(`Suivi de la commande ${r.orderRef} : ${error.message}`)
}

/** Traite une commande payée avec le moteur du 31/10. */
export async function traiterCommandePayee(
  client: SupabaseClient,
  commande: CommandePayee,
  deps: Dependances = { lireTransactions: lireTransactionsCommande }
): Promise<ResultatCommande> {
  if (commande.id === null || commande.id === undefined || String(commande.id).trim() === '') {
    throw new Error('Commande Shopify sans id')
  }
  const orderRef = String(commande.id).trim()
  const canal: Canal = commande.source_name === 'pos' ? 'in_store' : 'online'
  const sans = (issue: IssueCommande, customerId: string | null = null): ResultatCommande => ({
    issue,
    orderRef,
    canal,
    customerId,
    baseCents: null,
    gainCents: null,
  })

  let resultat: ResultatCommande
  if (canal === 'in_store' && !commande.customer) {
    resultat = sans('caisse_sans_client')
  } else {
    const customerId = await trouverClient(client, commande)
    if (!customerId) {
      resultat = sans('client_inconnu')
    } else {
      const transactions = payeeEnCarteCadeau(commande) ? await deps.lireTransactions(orderRef) : null
      const base = baseDeCagnotte(commande, transactions)
      if (base.ecartSousTotalCents !== null && base.ecartSousTotalCents !== 0) {
        console.warn(`[fidelite] commande ${orderRef} : écart de ${base.ecartSousTotalCents} centimes avec subtotal_price`)
      }
      const codes = (commande.discount_codes ?? []).map((d) => d?.code?.trim() ?? '').filter((c) => c.length > 0)
      try {
        const r = await crediterAchat(client, {
          customerId,
          orderRef,
          canal,
          baseCents: base.baseCents,
          le: instantDeVente(commande),
          codeParrain: codes.find((c) => CODE_PARRAIN.test(c)) ?? null,
          codesRemise: codes,
        })
        if (r.credite) {
          resultat = { issue: 'credite', orderRef, canal, customerId, baseCents: base.baseCents, gainCents: r.gainCents }
        } else {
          const issue = r.raison === 'sans_carte' ? 'sans_carte' : r.raison === 'carte_bloquee' ? 'carte_bloquee' : 'deja_traite'
          resultat = { ...sans(issue, customerId), baseCents: base.baseCents }
        }
      } catch (e) {
        if (e instanceof ErreurCagnotte && e.code === 'client_anonymise') resultat = sans('client_anonymise', customerId)
        else throw e
      }
    }
  }

  await tracer(client, resultat)
  return resultat
}
