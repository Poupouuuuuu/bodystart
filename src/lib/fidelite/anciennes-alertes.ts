// Alertes de commande créées par l'application du site en juin 2026 : signées
// avec une autre clé que celles de l'admin, elles ont toujours été refusées
// (constaté le 22/12/2026). Shopify ne montre à l'application que les siennes :
// celles créées dans l'admin ne peuvent pas être touchées ici.
import { shopifyAdminFetch } from '@/lib/shopify/client'

const CHEMINS = ['/api/loyalty/shopify-webhook', '/api/loyalty/shopify-webhook-refund']

export async function retirerAnciennesAlertes(): Promise<number> {
  const { webhookSubscriptions } = await shopifyAdminFetch<{ webhookSubscriptions: { nodes: { id: string; uri: string }[] } }>(
    'query AlertesDeLApp { webhookSubscriptions(first: 50) { nodes { id uri } } }'
  )
  let retirees = 0
  for (const { id, uri } of webhookSubscriptions.nodes) {
    if (!CHEMINS.some((c) => uri.endsWith(c))) continue
    const r = await shopifyAdminFetch<{ webhookSubscriptionDelete: { userErrors: { message: string }[] } }>(
      'mutation RetirerAlerte($id: ID!) { webhookSubscriptionDelete(id: $id) { userErrors { message } } }',
      { id }
    )
    if (r.webhookSubscriptionDelete.userErrors.length) console.warn('[anciennes alertes]', r.webhookSubscriptionDelete.userErrors[0].message)
    else retirees++
  }
  return retirees
}
