/**
 * Commande Shopify payée → cagnotte. Appelé par /api/loyalty/shopify-webhook
 * seulement si moteurActif() ; sinon l'ancien moteur fait comme avant.
 *
 *   1. Client : son compte Shopify, jamais le téléphone tapé pour la livraison.
 *      En boutique, un client rattaché à la vente avec un numéro devient membre
 *      s'il ne l'est pas (CGV 13.1). En ligne, il faut avoir activé sa cagnotte.
 *   2. Bon BON5, BON10 ou BON20 : Shopify a déjà fait la remise, on débite.
 *   3. Gain, bonus, parrainage, au taux d'avant l'achat.
 *   4. Issue écrite dans loyalty_order_outcomes ; étiquettes de bons à jour.
 *
 * Rejouable : Shopify renvoie ses webhooks, une commande ne compte qu'une fois
 * (références uniques en base). Une erreur remonte (500) et Shopify réessaie.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { moneyStringToCents, type ShopifyOrderPayload } from '@/lib/loyalty/parse-shopify-order'
import { normalizeToE164 } from '@/lib/loyalty/phone'
import { createLoyaltyCustomer } from '@/lib/loyalty/upsert-customer'
import { baseDeCagnotte, payeeEnCarteCadeau, type CommandeShopify, type TransactionShopify } from './base-commande'
import { synchroniserBons } from './bons'
import { adherer, crediterAchat, ErreurCagnotte, ouvrir, utiliserBon, type Canal } from './moteur'
import { bonDuCode } from './regles'
import { lireTransactionsCommande } from './transactions-commande'

export type CommandePayee = ShopifyOrderPayload &
  CommandeShopify & {
    source_name?: string | null
    processed_at?: string | null
    created_at?: string | null
    note?: string | null
    note_attributes?: ({ name?: string | null; value?: string | null } | null)[] | null
  }

export type IssueCommande = 'credite' | 'deja_traite' | 'caisse_sans_client' | 'client_inconnu' | 'sans_carte' | 'carte_bloquee' | 'client_anonymise'

export type ResultatCommande = {
  issue: IssueCommande
  orderRef: string
  canal: Canal
  customerId: string | null
  baseCents: number | null
  gainCents: number | null
  bonCents: number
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

const CODE_PARRAIN = /\bBS-[A-Z0-9]{5}\b/i

/** Code d'un parrain : code de réduction, champ du panier, ou note écrite en caisse. */
export function codeParrain(c: CommandePayee): string | null {
  const textes = [...(c.discount_codes ?? []).map((d) => d?.code), ...(c.note_attributes ?? []).map((n) => n?.value), c.note]
  for (const t of textes) {
    const code = CODE_PARRAIN.exec(t ?? '')?.[0]
    if (code) return code.toUpperCase()
  }
  return null
}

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

async function trouverClient(client: SupabaseClient, c: CommandePayee, canal: Canal): Promise<string | null> {
  const numero = String(c.customer?.id ?? '').split('/').pop()?.trim()
  if (!numero) return null
  const gid = `gid://shopify/Customer/${numero}`
  const lire = async (colonne: string, valeurs: string[]) => {
    const { data, error } = await client.from('loyalty_customers').select('id, shopify_customer_id').in(colonne, valeurs).limit(1).maybeSingle()
    if (error) throw new Error(`Recherche du client : ${error.message}`)
    return data as { id: string; shopify_customer_id: string | null } | null
  }
  const connu = await lire('shopify_customer_id', [numero, gid])
  if (connu) return connu.id

  // Numéro ou e-mail de la fiche client Shopify, seulement pour une fiche de
  // cagnotte encore reliée à aucun compte.
  const telephone = normalizeToE164(c.customer?.phone ?? c.customer?.default_address?.phone ?? '')
  const email = c.customer?.email?.trim().toLowerCase()
  const libre = (canal === 'in_store' && telephone ? await lire('phone', [telephone]) : null) ?? (email ? await lire('email', [email]) : null)
  if (libre) {
    if (libre.shopify_customer_id) return null
    const { error } = await client.from('loyalty_customers').update({ shopify_customer_id: gid }).eq('id', libre.id).is('shopify_customer_id', null)
    if (error) throw new Error(`Rattachement du client : ${error.message}`)
    return libre.id
  }
  if (canal !== 'in_store' || !telephone) return null
  const nouveau = await createLoyaltyCustomer(client, {
    phone: telephone,
    firstName: c.customer?.first_name?.trim() ?? '',
    email: email ?? null,
    shopifyCustomerId: gid,
    source: 'in_store',
  })
  return nouveau?.id ?? null
}

async function tracer(client: SupabaseClient, r: ResultatCommande): Promise<void> {
  if (r.issue === 'deja_traite') return
  const { error } = await client.from('loyalty_order_outcomes').upsert(
    { order_ref: r.orderRef, channel: r.canal, outcome: ISSUE_EN_BASE[r.issue], customer_id: r.customerId, base_cents: r.baseCents, earned_cents: r.gainCents },
    { onConflict: 'order_ref', ignoreDuplicates: true }
  )
  if (error) throw new Error(`Suivi de la commande ${r.orderRef} : ${error.message}`)
}

export async function traiterCommandePayee(
  client: SupabaseClient,
  commande: CommandePayee,
  deps: Dependances = { lireTransactions: lireTransactionsCommande }
): Promise<ResultatCommande> {
  const orderRef = String(commande.id ?? '').trim()
  if (!orderRef) throw new Error('Commande Shopify sans id')
  await ouvrir(client)

  const canal: Canal = commande.source_name === 'pos' ? 'in_store' : 'online'
  const codes = (commande.discount_codes ?? []).map((d) => d?.code?.trim() ?? '').filter(Boolean)
  const remise = (commande.discount_codes ?? []).find((d) => bonDuCode(d?.code))
  const bon = bonDuCode(remise?.code)
  const r: ResultatCommande = { issue: 'credite', orderRef, canal, customerId: null, baseCents: null, gainCents: null, bonCents: 0 }
  const touches: (string | null)[] = []

  r.customerId = await trouverClient(client, commande, canal)
  if (!r.customerId) {
    r.issue = canal === 'in_store' && !commande.customer ? 'caisse_sans_client' : 'client_inconnu'
    if (bon) console.error(`[fidelite] commande ${orderRef} : ${bon.code} utilisé sans fiche de cagnotte, rien débité`)
  } else {
    touches.push(r.customerId)
    try {
      if (canal === 'in_store') await adherer(client, r.customerId, 'boutique')
      if (bon) {
        // Montant vraiment déduit : une petite commande peut borner la remise.
        const deduit = moneyStringToCents(remise?.amount ?? null)
        r.bonCents = deduit > 0 ? Math.min(deduit, bon.cents) : bon.cents
        await utiliserBon(client, { customerId: r.customerId, orderRef, cents: r.bonCents, canal })
      }
      const base = baseDeCagnotte(commande, payeeEnCarteCadeau(commande) ? await deps.lireTransactions(orderRef) : null)
      r.baseCents = base.baseCents
      const gain = await crediterAchat(client, {
        customerId: r.customerId,
        orderRef,
        canal,
        baseCents: base.baseCents,
        le: instantDeVente(commande),
        codeParrain: codeParrain(commande),
        codesRemise: codes,
      })
      if (gain.credite) {
        r.gainCents = gain.gainCents
        touches.push(gain.parrainId)
      } else r.issue = gain.raison
    } catch (e) {
      if (!(e instanceof ErreurCagnotte && e.code === 'client_anonymise')) throw e
      r.issue = 'client_anonymise'
    }
  }
  await tracer(client, r)
  await synchroniserBons(client, touches)
  return r
}
