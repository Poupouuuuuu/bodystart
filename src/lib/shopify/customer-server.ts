import { shopifyFetch } from './client'
import { CUSTOMER_UPDATE, GET_CUSTOMER_SESSION } from './queries/customer'
import type { Customer } from './customer'

export type ClientSession = Pick<Customer, 'id' | 'email' | 'firstName' | 'lastName' | 'phone' | 'createdAt'>

/**
 * Récupère un client Shopify côté serveur via son access token.
 * Utilisable dans les API routes et Server Components (pas de localStorage/document).
 */
export async function getCustomer(accessToken: string): Promise<ClientSession | null> {
  try {
    const data = await shopifyFetch<{ customer: ClientSession | null }>(
      GET_CUSTOMER_SESSION,
      { customerAccessToken: accessToken }
    )
    return data.customer
  } catch {
    return null
  }
}

/**
 * Met à jour le téléphone du profil Shopify côté serveur (best-effort).
 * Utilisé pour synchroniser profil ← cagnotte/parrainage à l'enrôlement.
 * `phoneE164` doit déjà être en E.164 (+33…). Ne throw jamais.
 */
export async function updateCustomerPhoneServer(accessToken: string, phoneE164: string): Promise<void> {
  try {
    await shopifyFetch(CUSTOMER_UPDATE, {
      customerAccessToken: accessToken,
      customer: { phone: phoneE164 },
    })
  } catch (err) {
    console.warn('[updateCustomerPhoneServer] non-blocking failure:', err)
  }
}
