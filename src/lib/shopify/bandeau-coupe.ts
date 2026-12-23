// Bandeaux coupés depuis Shopify, sans mise en ligne (23/12/2026) : métachamp
// boutique `bodystart.bandeau_coupe`, une ou plusieurs clés de lib/fermetures
// séparées par des virgules. Vide ou absent : rien n'est coupé.
import { shopifyAdminFetch } from './client'

export async function clesCoupees(): Promise<string[]> {
  const r = await shopifyAdminFetch<{ shop: { metafield: { value: string } | null } }>(
    'query BandeauCoupe { shop { metafield(namespace: "bodystart", key: "bandeau_coupe") { value } } }'
  )
  return (r.shop.metafield?.value ?? '').split(/[\s,;]+/).filter(Boolean)
}
