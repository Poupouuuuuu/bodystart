// La carte cadeau est-elle publiée sur le site ? Le menu et le pied de page
// n'affichent son lien que dans ce cas (jamais de lien mort). L'API Storefront
// ne rend un produit que s'il est publié sur le canal du site. Relu au plus
// toutes les 15 minutes ; en cas d'erreur, pas de lien, et rien en cache.

import { cacheOrdonne } from '@/lib/ordre-rendu'
import { LIEN_CARTE_CADEAU } from '@/lib/menu'
import { shopifyFetch } from './client'

const REQUETE = /* GraphQL */ `
  query CarteCadeauPubliee($handle: String!) {
    product(handle: $handle) {
      isGiftCard
    }
  }
`

const lire = cacheOrdonne(
  async (): Promise<boolean> => {
    const handle = LIEN_CARTE_CADEAU.href.replace('/products/', '')
    const data = await shopifyFetch<{ product: { isGiftCard: boolean } | null }>(REQUETE, { handle })
    return data.product?.isGiftCard === true
  },
  ['carte-cadeau-publiee-v1'],
  { revalidate: 900 }
)

export async function carteCadeauPubliee(): Promise<boolean> {
  try {
    return await lire()
  } catch (err) {
    console.error('[carte cadeau] lecture de la publication en échec :', err)
    return false
  }
}
