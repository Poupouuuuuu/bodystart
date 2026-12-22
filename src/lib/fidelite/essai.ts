// Essai en caisse, cagnotte fermée : seules les ventes d'une fiche client
// Shopify portant l'étiquette ci-dessous passent dans la nouvelle cagnotte.
// L'étiquette se pose et se retire à la main dans l'admin Shopify. Au moindre
// doute, la vente suit l'ancien moteur, comme toutes les autres. Production
// seulement ; sans effet une fois la cagnotte ouverte.
import type { SupabaseClient } from '@supabase/supabase-js'
import { shopifyAdminFetch } from '@/lib/shopify/client'
import { CAGNOTTE_OUVERTE } from './ouverture'

export const ETIQUETTE_ESSAI = 'cagnotte-essai'
const DELAI_MS = 4000

const possible = () => !CAGNOTTE_OUVERTE && process.env.VERCEL_ENV === 'production'

type Vente = {
  customer?: { id?: string | number | null; phone?: string | null; default_address?: { phone?: string | null } | null } | null
}
type Fiche = { customer: { tags: string[]; defaultAddress: { phone: string | null } | null } | null }

/**
 * La vente, si elle vient d'une fiche d'essai ; null sinon. Shopify ne met plus
 * les étiquettes dans la commande (2025-01) : on les lit. Le numéro de
 * l'adresse de la fiche complète la vente si la caisse n'en transmet aucun.
 */
export async function venteDEssai<T extends Vente>(commande: T): Promise<T | null> {
  const numero = String(commande.customer?.id ?? '').split('/').pop()?.trim()
  if (!possible() || !numero) return null
  let minuteur: ReturnType<typeof setTimeout> | undefined
  try {
    const { customer } = await Promise.race([
      shopifyAdminFetch<Fiche>(`query FicheDEssai($id: ID!) { customer(id: $id) { tags defaultAddress { phone } } }`, {
        id: `gid://shopify/Customer/${numero}`,
      }),
      new Promise<never>((_, non) => {
        minuteur = setTimeout(() => non(new Error('Shopify trop lent')), DELAI_MS)
      }),
    ])
    if (!customer?.tags.includes(ETIQUETTE_ESSAI)) return null
    const connu = commande.customer?.phone || commande.customer?.default_address?.phone
    return connu ? commande : { ...commande, customer: { ...commande.customer, default_address: customer.defaultAddress } }
  } catch (err) {
    console.error('[cagnotte] étiquette d’essai illisible, ancien moteur :', err)
    return null
  } finally {
    clearTimeout(minuteur)
  }
}

/** Commande déjà passée dans la nouvelle cagnotte pendant l'essai : ses renvois et ses remboursements la suivent. */
export async function commandeDEssai(base: () => SupabaseClient, orderRef: string): Promise<boolean> {
  if (!possible()) return false
  const { data, error } = await base().from('loyalty_order_outcomes').select('order_ref').eq('order_ref', orderRef).maybeSingle()
  if (error) console.error('[cagnotte] commande d’essai illisible, ancien moteur :', error.message)
  return !!data
}
