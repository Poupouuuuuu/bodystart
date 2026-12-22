/**
 * Resolution session Shopify -> loyalty_customer.
 *
 * Strategie 2 niveaux :
 *   1. Match prioritaire par shopify_customer_id.
 *   2. Fallback : match par email + auto-upgrade (UPDATE shopify_customer_id
 *      pour stabiliser le lien primary).
 *
 * Si rien trouve : { state: 'not_enrolled' } => le front affiche le bloc
 * d'enrolment (demander le telephone E.164).
 */
import { numeroConnu } from '@/lib/loyalty/phone'
import { cookies } from 'next/headers'
import { estApercu } from '@/lib/apercu'
import { CONNEXION_PAR_CODE } from '@/lib/connexion-code/config'
import { clientParCode } from '@/lib/connexion-code/session'
import { getCustomer } from '@/lib/shopify/customer-server'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { getLoyaltyAdminClient } from './supabase-admin'

const SHOPIFY_TOKEN_COOKIE = 'body-start-customer-token'

export interface ShopifyContext {
  id: string
  email: string
  firstName: string
}

export interface LoyaltyCustomerRow {
  id: string
  /** Null : cagnotte née en caisse, le site ne connaît pas le numéro. */
  phone: string | null
  email: string | null
  firstName: string
  referralCode: string
  loyaltyBalanceCents: number
  hasFirstPurchase: boolean
  referralCommissionUntil: string | null
  shopifyCustomerId: string | null
}

export type ResolveResult =
  | { state: 'logged_out' }
  | { state: 'not_enrolled'; shopify: ShopifyContext }
  | { state: 'enrolled'; shopify: ShopifyContext; customer: LoyaltyCustomerRow }

function rowToCustomer(row: {
  id: string
  phone: string
  email: string | null
  first_name: string
  referral_code: string
  loyalty_balance_cents: number
  has_first_purchase: boolean
  referral_commission_until: string | null
  shopify_customer_id: string | null
}): LoyaltyCustomerRow {
  return {
    id: row.id,
    phone: numeroConnu(row.phone),
    email: row.email,
    firstName: row.first_name,
    referralCode: row.referral_code,
    loyaltyBalanceCents: row.loyalty_balance_cents,
    hasFirstPurchase: row.has_first_purchase,
    referralCommissionUntil: row.referral_commission_until,
    shopifyCustomerId: row.shopify_customer_id,
  }
}

async function clientParMotDePasse() {
  const jeton = (await cookies()).get(SHOPIFY_TOKEN_COOKIE)?.value
  return jeton ? getCustomer(jeton) : null
}

export async function resolveLoyaltyForSession(): Promise<ResolveResult> {
  // 1 et 2. Le client Shopify de la session
  const shopifyCustomer = CONNEXION_PAR_CODE ? await clientParCode() : await clientParMotDePasse()
  if (!shopifyCustomer) {
    return { state: 'logged_out' }
  }

  const shopify: ShopifyContext = {
    id: shopifyCustomer.id,
    email: shopifyCustomer.email,
    firstName: shopifyCustomer.firstName,
  }

  const admin = getLoyaltyAdminClient()
  const SELECT = 'id, phone, email, first_name, referral_code, loyalty_balance_cents, has_first_purchase, referral_commission_until, shopify_customer_id, created_at'

  // 3. Lookup prioritaire par compte Shopify. Deux formats en base : le gid
  // (activation en ligne) et le numéro seul (fiche créée par une commande).
  const numeroCompte = shopify.id.split('/').pop() ?? shopify.id
  const byShopifyId = await admin
    .from('loyalty_customers')
    .select(SELECT)
    .in('shopify_customer_id', [shopify.id, numeroCompte])
  let siennes = byShopifyId.data ?? []
  // Fiche de caisse à laquelle le client a ajouté son e-mail (nouvelle cagnotte).
  if (CAGNOTTE_OUVERTE && siennes.length === 0) {
    siennes = (await admin.from('loyalty_customers').select(SELECT).in('shopify_caisse_id', [shopify.id])).data ?? []
  }
  const sienne = siennes.find((l) => l.shopify_customer_id === shopify.id) ?? siennes[0]
  if (sienne) {
    return { state: 'enrolled', shopify, customer: rowToCustomer(sienne) }
  }

  // 4. Fallback : lookup par email
  if (!shopify.email) {
    return { state: 'not_enrolled', shopify }
  }
  const byEmail = await admin
    .from('loyalty_customers')
    .select(SELECT)
    .eq('email', shopify.email)
    .maybeSingle()

  if (!byEmail.data) {
    return { state: 'not_enrolled', shopify }
  }

  // Fiche déjà reliée à un autre compte : l'e-mail ne suffit pas si le compte
  // connecté a été créé après elle. Le rattachement se fait en boutique.
  if (
    byEmail.data.shopify_customer_id &&
    Date.parse(shopifyCustomer.createdAt) > Date.parse(byEmail.data.created_at)
  ) {
    return { state: 'not_enrolled', shopify }
  }

  // 5. Auto-upgrade : on lie shopify_customer_id pour stabiliser
  if (!byEmail.data.shopify_customer_id && !estApercu()) {
    try {
      await admin
        .from('loyalty_customers')
        .update({ shopify_customer_id: shopify.id })
        .eq('id', byEmail.data.id)
    } catch (err) {
      // Conflit UNIQUE possible (cas marginal : 2 comptes Shopify pour 1 phone loyalty)
      // On laisse le client garder son ancien lien, on log juste.
      console.warn('[resolveLoyaltyForSession] auto-upgrade failed (non-blocking):', err)
    }
  }

  return { state: 'enrolled', shopify, customer: rowToCustomer(byEmail.data) }
}
