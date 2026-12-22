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

/**
 * Vente d'une fiche d'essai ? Shopify ne met plus les étiquettes dans la
 * commande (2025-01) : on les lit. Rien d'autre : au forfait Basic, demander
 * le téléphone ou l'adresse d'un client fait refuser toute la lecture.
 */
export async function venteDEssai(commande: { customer?: { id?: string | number | null } | null }): Promise<boolean> {
  const numero = String(commande.customer?.id ?? '').split('/').pop()?.trim()
  if (!possible() || !numero) return false
  let minuteur: ReturnType<typeof setTimeout> | undefined
  try {
    const { customer } = await Promise.race([
      shopifyAdminFetch<{ customer: { tags: string[] } | null }>(`query FicheDEssai($id: ID!) { customer(id: $id) { tags } }`, {
        id: `gid://shopify/Customer/${numero}`,
      }),
      new Promise<never>((_, non) => {
        minuteur = setTimeout(() => non(new Error('Shopify trop lent')), DELAI_MS)
      }),
    ])
    return customer?.tags.includes(ETIQUETTE_ESSAI) ?? false
  } catch (err) {
    console.error('[cagnotte] étiquette d’essai illisible, ancien moteur :', err)
    return false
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
