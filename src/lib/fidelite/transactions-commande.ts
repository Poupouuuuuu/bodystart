/**
 * Transactions de paiement d'une commande Shopify (Admin API, lecture seule),
 * pour retirer de la base de cagnotte la part payée en carte cadeau
 * (base-commande.ts). Le payload du webhook orders/paid ne les contient pas.
 *
 * Côté serveur uniquement. Rien ne l'appelle encore : le webhook passera
 * dessus au lancement, seulement pour une commande payée en carte cadeau.
 */
import { shopifyAdminFetch } from '@/lib/shopify/client'
import type { TransactionShopify } from './base-commande'

const TRANSACTIONS_COMMANDE = /* GraphQL */ `
  query TransactionsCommandeFidelite($id: ID!) {
    order(id: $id) {
      id
      transactions(first: 100) {
        gateway
        kind
        status
        amountSet {
          shopMoney {
            amount
          }
        }
      }
    }
  }
`

type ReponseTransactions = {
  order: { id: string; transactions: TransactionShopify[] } | null
}

/** gid Shopify d'une commande à partir de l'id numérique du webhook. */
export function gidCommande(id: string | number): string {
  const brut = String(id).trim()
  if (brut.startsWith('gid://shopify/Order/')) return brut
  if (!/^\d+$/.test(brut)) throw new Error(`Identifiant de commande Shopify invalide : ${brut}`)
  return `gid://shopify/Order/${brut}`
}

/** Transactions de la commande ; erreur si Shopify ne la trouve pas. */
export async function lireTransactionsCommande(id: string | number): Promise<TransactionShopify[]> {
  const gid = gidCommande(id)
  const data = await shopifyAdminFetch<ReponseTransactions>(TRANSACTIONS_COMMANDE, { id: gid })
  if (!data.order) throw new Error(`Commande Shopify introuvable : ${gid}`)
  return data.order.transactions ?? []
}
