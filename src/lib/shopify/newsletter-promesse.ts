// Promesse du code de bienvenue (E7, 02/12/2026) : métachamp boutique
// bodystart.newsletter_promesse (booléen), lu par l'Admin API côté serveur,
// cache 15 min. Absent, faux ou illisible = aucune promesse : la popup
// « -5 % » ne s'affiche pas et l'inscription ne promet aucun code. À passer
// à true dans l'admin Shopify seulement quand l'automatisation de bienvenue
// (Shopify Email) est active. Voir lib/newsletter-inscription.

import { unstable_cache } from 'next/cache'
import { lirePromesse } from '@/lib/newsletter-inscription'
import { shopifyAdminFetch } from './client'

const GET_PROMESSE = `query PromesseNewsletter { shop { metafield(namespace: "bodystart", key: "newsletter_promesse") { value } } }`

/** Une erreur n'est pas mise en cache (elle remonte) : nouvel essai au prochain appel. */
const promesseEnCache = unstable_cache(
  async () => {
    const data = await shopifyAdminFetch<{ shop: { metafield: { value: string } | null } }>(GET_PROMESSE)
    return lirePromesse(data.shop.metafield?.value ?? null)
  },
  ['newsletter-promesse'],
  { revalidate: 900 }
)

export async function getPromesseNewsletter(): Promise<boolean> {
  try {
    return await promesseEnCache()
  } catch (err) {
    console.error('[newsletter-promesse] lecture en échec, aucune promesse :', err)
    return false
  }
}
