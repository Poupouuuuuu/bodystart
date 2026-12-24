/**
 * Commande Shopify payée → cagnotte. Appelé par /api/loyalty/shopify-webhook
 * seulement si moteurActif() ; sinon l'ancien moteur fait comme avant.
 *
 *   1. Client : son compte Shopify, jamais le téléphone tapé pour la livraison.
 *      En boutique, la fiche Shopify rattachée à la vente suffit : sa cagnotte
 *      est trouvée ou créée, sans qu'il ouvre jamais le site (l'équipe trouve la
 *      fiche par le numéro ; le site, au forfait Basic, ne reçoit pas ce numéro). En ligne, il faut avoir activé sa cagnotte.
 *   2. Bon BON5, BON10 ou BON20 : Shopify a déjà fait la remise, on débite.
 *   3. Gain, bonus, parrainage, au taux d'avant l'achat.
 *   4. Issue écrite dans loyalty_order_outcomes ; étiquettes de bons à jour.
 *
 * Rejouable : Shopify renvoie ses webhooks, une commande ne compte qu'une fois
 * (références uniques en base). Une erreur remonte (500) et Shopify réessaie.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import { parrainPermis } from '@/lib/partenaires/programme'
import { moneyStringToCents, type ShopifyOrderPayload } from '@/lib/loyalty/parse-shopify-order'
import { normalizeToE164, numeroDeFiche } from '@/lib/loyalty/phone'
import { createLoyaltyCustomer } from '@/lib/loyalty/upsert-customer'
import { baseDeCagnotte, payeeEnCarteCadeau, type CommandeShopify, type TransactionShopify } from './base-commande'
import { synchroniserBons, synchroniserDiamant } from './bons'
import { adherer, crediterAchat, ErreurCagnotte, ouvrir, utiliserBon, type Canal } from './moteur'
import { bonDuCode } from './regles'
import { lireTransactionsCommande } from './transactions-commande'
import { OUVERTE_LE } from './ouverture'

export type CommandePayee = ShopifyOrderPayload &
  CommandeShopify & {
    source_name?: string | null
    processed_at?: string | null
    created_at?: string | null
  }

export type IssueCommande = 'credite' | 'deja_traite' | 'caisse_sans_client' | 'client_inconnu' | 'sans_carte' | 'carte_bloquee' | 'client_anonymise'

export type ResultatCommande = {
  issue: IssueCommande
  orderRef: string
  canal: Canal
  customerId: string | null
  baseCents: number | null
  gainCents: number | null
  /** Bienvenue et parrainage touchés par ce client sur cet achat. */
  bonusCents: number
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

const CODE_PARRAIN = /^BS-[A-Z0-9]{5}$/

/** Ancien code BS- utilisé comme remise de 10 € (jusqu'au 31/03/2027). Sinon, le code se donne à l'activation. */
export const codeParrain = (c: CommandePayee): string | null =>
  (c.discount_codes ?? []).map((d) => d?.code?.trim().toUpperCase() ?? '').find((code) => CODE_PARRAIN.test(code)) ?? null

export type Dependances = {
  lireTransactions: (orderId: string) => Promise<TransactionShopify[]>
}

export function instantDeVente(c: CommandePayee): Date {
  for (const v of [c.processed_at, c.created_at]) {
    const t = v ? Date.parse(v) : NaN
    if (Number.isFinite(t)) return new Date(t)
  }
  return new Date()
}

type Fiche = { id: string; shopify_customer_id: string | null; shopify_caisse_id: string | null }

async function trouverClient(client: SupabaseClient, c: CommandePayee, canal: Canal): Promise<string | null> {
  const numero = String(c.customer?.id ?? '').split('/').pop()?.trim()
  if (!numero) return null
  const gid = `gid://shopify/Customer/${numero}`
  const lire = async (colonne: string, valeurs: string[]) => {
    const { data, error } = await client
      .from('loyalty_customers')
      .select('id, shopify_customer_id, shopify_caisse_id')
      .in(colonne, valeurs)
      .limit(1)
      .maybeSingle()
    if (error) throw new Error(`Recherche du client : ${error.message}`)
    return data as Fiche | null
  }
  // bon_max_cents à -1 : les étiquettes partent aussi sur la fiche qu'on relie.
  const relier = async (id: string, colonne: 'shopify_customer_id' | 'shopify_caisse_id') => {
    const { error } = await client.from('loyalty_customers').update({ [colonne]: gid, bon_max_cents: -1 }).eq('id', id).is(colonne, null)
    if (error) throw new Error(`Rattachement du client : ${error.message}`)
    return id
  }
  const connu = (await lire('shopify_customer_id', [numero, gid])) ?? (await lire('shopify_caisse_id', [gid]))
  if (connu) return connu.id

  // En caisse, le numéro, quand Shopify le transmet, désigne la cagnotte, même si
  // elle est née d'un compte en ligne que la caisse ne connaît pas.
  const telephone = canal === 'in_store' ? normalizeToE164(c.customer?.phone ?? c.customer?.default_address?.phone ?? c.phone ?? '') : null
  if (telephone) {
    const fiche = await lire('phone', [telephone])
    if (fiche) return fiche.shopify_caisse_id ? fiche.id : relier(fiche.id, 'shopify_caisse_id')
  }
  // Même e-mail : seulement pour une cagnotte encore reliée à aucun compte.
  const email = c.customer?.email?.trim().toLowerCase()
  const libre = email ? await lire('email', [email]) : null
  if (libre) return libre.shopify_customer_id ? null : relier(libre.id, 'shopify_customer_id')

  if (canal !== 'in_store') return null
  const nouveau = await createLoyaltyCustomer(client, {
    phone: telephone ?? numeroDeFiche(numero),
    firstName: c.customer?.first_name?.trim() ?? '',
    email: email ?? null,
    shopifyCustomerId: gid,
    source: 'in_store',
  })
  return nouveau?.id ?? null
}

async function tracer(client: SupabaseClient, r: ResultatCommande, remplacer: boolean): Promise<void> {
  if (r.issue === 'deja_traite') return
  const { error } = await client.from('loyalty_order_outcomes').upsert(
    { order_ref: r.orderRef, channel: r.canal, outcome: ISSUE_EN_BASE[r.issue], customer_id: r.customerId, base_cents: r.baseCents, earned_cents: r.gainCents },
    { onConflict: 'order_ref', ignoreDuplicates: !remplacer }
  )
  if (error) throw new Error(`Suivi de la commande ${r.orderRef} : ${error.message}`)
}

export async function traiterCommandePayee(
  client: SupabaseClient,
  commande: CommandePayee,
  deps: Dependances = { lireTransactions: lireTransactionsCommande },
  /** Vente d'essai, cagnotte fermée : ne reprend aucun membre (voir essai.ts). */
  essai = false,
  /** Rattrapage : la nouvelle issue remplace « sans client ». */
  remplacer = false,
  /** Page /caisse : cagnotte déjà trouvée par le numéro, la vente n'a pas de client dans Shopify. */
  membre: string | null = null,
  /** Commande du site payée avant l'activation de la cagnotte. */
  sansParrainage = false
): Promise<ResultatCommande> {
  const orderRef = String(commande.id ?? '').trim()
  if (!orderRef) throw new Error('Commande Shopify sans id')
  if (!essai) await ouvrir(client)

  const canal: Canal = commande.source_name === 'pos' ? 'in_store' : 'online'
  const codes = (commande.discount_codes ?? []).map((d) => d?.code?.trim() ?? '').filter(Boolean)
  const remise = (commande.discount_codes ?? []).find((d) => bonDuCode(d?.code))
  const bon = bonDuCode(remise?.code)
  const r: ResultatCommande = { issue: 'credite', orderRef, canal, customerId: null, baseCents: null, gainCents: null, bonusCents: 0, bonCents: 0 }
  const touches: (string | null)[] = []

  r.customerId = membre ?? (await trouverClient(client, commande, canal))
  if (!r.customerId) {
    r.issue = canal === 'in_store' && !commande.customer ? 'caisse_sans_client' : 'client_inconnu'
    if (bon) console.error(`[fidelite] commande ${orderRef} : ${bon.code} utilisé sans fiche de cagnotte, rien débité`)
  } else {
    touches.push(r.customerId)
    try {
      if (canal === 'in_store') await adherer(client, r.customerId, 'boutique', { le: instantDeVente(commande), ref: orderRef })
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
        codeParrain: PARTENAIRES_OUVERTS ? await parrainPermis(client, codeParrain(commande)) : codeParrain(commande),
        codesRemise: codes,
        sansParrainage,
      })
      if (gain.credite) {
        r.gainCents = gain.gainCents
        r.bonusCents = gain.bonusCents + gain.parrainageCents
        touches.push(gain.parrainId)
      } else r.issue = gain.raison
    } catch (e) {
      if (!(e instanceof ErreurCagnotte && e.code === 'client_anonymise')) throw e
      r.issue = 'client_anonymise'
    }
  }
  // Refusée sur la page /caisse, la vente reste « sans client » : l'équipe peut encore la rattacher.
  if (!membre || r.issue === 'credite') await tracer(client, r, remplacer)
  await synchroniserBons(client, touches)
  await synchroniserDiamant(client, [r.customerId])
  return r
}

/** Client associé après la vente (CGV 13.2) : crédité jusqu'à 30 jours après elle. */
export const RATTRAPAGE_JOURS = 30
const PAYEES = new Set(['paid', 'partially_refunded'])

export type CommandeModifiee = CommandePayee & { financial_status?: string | null; cancelled_at?: string | null }

/** La commande modifiée a un client, est payée et date de moins de 30 jours. */
export function rattrapable(c: CommandeModifiee, maintenant = new Date()): boolean {
  const vente = Date.parse(c.processed_at ?? c.created_at ?? '')
  return (
    !!c.customer?.id && !c.cancelled_at && PAYEES.has(c.financial_status ?? '') &&
    maintenant.getTime() - vente <= RATTRAPAGE_JOURS * 864e5
  )
}

/** L'alerte « paiement » part à la même seconde que celle-ci : elle passe d'abord. */
const DELAI_ALERTE_MS = 10 * 60_000

/** Vente payée depuis l'ouverture et jamais vue ici : son alerte « paiement » s'est perdue (24/12/2026). */
export function alertePerdue(c: CommandeModifiee, maintenant = new Date()): boolean {
  const vente = Date.parse(c.processed_at ?? c.created_at ?? '')
  return vente >= Date.parse(OUVERTE_LE) && maintenant.getTime() - vente >= DELAI_ALERTE_MS
}

/**
 * Vente passée sans client, associée ensuite à une fiche dans Shopify : créditée comme si le client avait été là, au taux du jour de
 * la vente. Null si rien à rattraper. Jamais deux fois : l'issue d'une vente
 * créditée n'est pas reprise, et la base refuse une référence déjà vue.
 * Une vente inconnue ici est rattrapée si son alerte s'est perdue, jamais si
 * elle date d'avant l'ouverture. Une note ajoutée à la commande dans Shopify suffit.
 */
export async function rattraperCommande(client: SupabaseClient, commande: CommandeModifiee, essai = false): Promise<ResultatCommande | null> {
  if (!rattrapable(commande)) return null
  const { data, error } = await client.from('loyalty_order_outcomes').select('outcome').eq('order_ref', String(commande.id)).maybeSingle()
  if (error) throw new Error(`Suivi de la commande ${commande.id} : ${error.message}`)
  const issue = (data as { outcome: string } | null)?.outcome
  if (issue ? issue !== ISSUE_EN_BASE.caisse_sans_client && issue !== ISSUE_EN_BASE.client_inconnu : !essai && !alertePerdue(commande)) return null
  // Commande du site d'un client qui a activé sa cagnotte ensuite : même règle qu'à l'activation (avant-activation.ts).
  const avantActivation = issue === ISSUE_EN_BASE.client_inconnu && commande.source_name !== 'pos'
  return traiterCommandePayee(client, commande, undefined, essai, true, null, avantActivation)
}
