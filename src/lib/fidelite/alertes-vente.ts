// Les alertes de vente dont vit la cagnotte, créées par l'application du site
// (11/06/2026) et donc signées avec sa clé, SHOPIFY_WEBHOOK_SECRET. Celles créées
// à la main dans l'admin sont signées avec une autre clé : le site les refuse.
//
// Dans la nuit du 24/12/2026, un nettoyage écrit par le site a supprimé ces deux
// alertes en les prenant pour des anciennes : plus aucune vente n'arrivait. Shopify
// peut aussi retirer une alerte après des échecs répétés (site en panne). Toutes
// les heures, celles qui manquent sont recréées (/api/fidelite/veille).
//
// Même chose pour « Mise à jour de produit » (28/12/2026), qui prévient Bing d'une fiche
// modifiée (/api/indexnow/webhook) : créée à la main dans l'admin, elle était refusée à
// chaque appel (569 sur 569 le 25/12). Elle ne touche pas la cagnotte : si elle manque,
// c'est noté dans le relevé, sans alerter.
//
// Crée ces trois alertes, rien d'autre. Ne supprime et ne modifie jamais.
// Production seulement (moteurActif, dans la route).
import { shopifyAdminFetch } from '@/lib/shopify/client'
import { getSiteUrl } from '@/lib/site-url'

const ALERTES = {
  paiement: { topic: 'ORDERS_PAID', chemin: '/api/loyalty/shopify-webhook' },
  maj: { topic: 'ORDERS_UPDATED', chemin: '/api/loyalty/shopify-webhook-refund' },
  produit: { topic: 'PRODUCTS_UPDATE', chemin: '/api/indexnow/webhook' },
} as const

const LIRE = 'query AlertesDuSite { webhookSubscriptions(first: 100) { nodes { topic uri } } }'
const CREER = /* GraphQL */ `
  mutation CreerAlerte($topic: WebhookSubscriptionTopic!, $alerte: WebhookSubscriptionInput!) {
    webhookSubscriptionCreate(topic: $topic, webhookSubscription: $alerte) {
      webhookSubscription { id }
      userErrors { message }
    }
  }
`

export interface EtatAlertes {
  /** « présente », « recréée », ou « impossible : … ». */
  paiement: string
  maj: string
  /** Fiche modifiée, pour Bing : sans effet sur la cagnotte. */
  produit: string
  /** Autres alertes de l'application (stock…), pour information. */
  autres: string[]
}

export async function assurerAlertesVente(): Promise<EtatAlertes> {
  const site = getSiteUrl()
  if (!site.startsWith('https://')) throw new Error('adresse du site absente')
  const { webhookSubscriptions } = await shopifyAdminFetch<{ webhookSubscriptions: { nodes: { topic: string; uri: string }[] } }>(LIRE)
  const nodes = webhookSubscriptions.nodes
  const est = (n: { topic: string; uri: string }, a: { topic: string; chemin: string }) => n.topic === a.topic && n.uri === site + a.chemin

  const assurer = async (a: (typeof ALERTES)[keyof typeof ALERTES]): Promise<string> => {
    if (nodes.some((n) => est(n, a))) return 'présente'
    try {
      const { webhookSubscriptionCreate: r } = await shopifyAdminFetch<{
        webhookSubscriptionCreate: { webhookSubscription: { id: string } | null; userErrors: { message: string }[] }
      }>(CREER, { topic: a.topic, alerte: { uri: site + a.chemin, format: 'JSON' } })
      return r.webhookSubscription ? 'recréée' : `impossible : ${r.userErrors[0]?.message ?? 'refus sans raison'}`
    } catch (err) {
      return `impossible : ${err instanceof Error ? err.message.slice(0, 200) : 'erreur'}`
    }
  }
  return {
    paiement: await assurer(ALERTES.paiement),
    maj: await assurer(ALERTES.maj),
    produit: await assurer(ALERTES.produit),
    autres: nodes.filter((n) => !Object.values(ALERTES).some((a) => est(n, a))).map((n) => `${n.topic} ${n.uri.replace(site, '')}`),
  }
}
