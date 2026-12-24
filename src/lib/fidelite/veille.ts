// Ventes que le site n'a jamais reçues (Gestion, 24/12/2026). Une alerte Shopify
// qui disparaît ne laisse aucune trace : ce matin-là, la cagnotte ne créditait plus
// rien et personne ne le voyait. Toutes les heures, les deux alertes de vente sont
// recréées si elles manquent (alertes-vente.ts), puis les ventes payées depuis
// deux jours sont comparées à celles que la cagnotte connaît.
//
// Vente avec client jamais reçue : toujours une alerte, il y a un crédit à rattraper.
// Sans client : rien à créditer. Elle prouve une panne tant qu'aucune vente plus
// récente n'est arrivée ; ensuite, elle est seulement citée (#2411, 24/12/2026).
//
// Résultat dans `bodystart.cagnotte_ventes_manquantes` (json, invisible de l'API
// Storefront), lu par Boutique le soir : numéros de vente seulement, aucune donnée
// personnelle. Ne crédite rien : une note ajoutée à la commande dans Shopify suffit
// à la rattraper (commande-payee.ts).
import type { SupabaseClient } from '@supabase/supabase-js'
import { shopifyAdminFetch } from '@/lib/shopify/client'
import { assurerAlertesVente, type EtatAlertes } from './alertes-vente'
import { OUVERTE_LE } from './ouverture'

const HEURE = 3600e3
/** En dessous, l'alerte peut encore arriver : Shopify réessaie. */
const RETARD_MS = 2 * HEURE
const FENETRE_MS = 48 * HEURE
const PAYEES = new Set(['PAID', 'PARTIALLY_REFUNDED'])

const VENTES = /* GraphQL */ `
  query VentesRecentes($q: String!) {
    shop { id }
    orders(first: 100, sortKey: CREATED_AT, reverse: true, query: $q) {
      nodes { id name processedAt test cancelledAt displayFinancialStatus customer { id } }
    }
  }
`
const ECRIRE =
  'mutation VentesManquantes($m: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $m) { userErrors { message } } }'

interface Vente {
  id: string
  name: string
  processedAt: string
  test: boolean
  cancelledAt: string | null
  displayFinancialStatus: string | null
  customer: { id: string } | null
}

export interface Veille {
  le: string
  /** « ok », ou la phrase à lire. */
  etat: string
  alertes: EtatAlertes | string
  verifiees: number
  /** Celles qui déclenchent l'alerte. */
  manquantes: { vente: string; heure: string; client: boolean }[]
  /** Sans client, jamais reçues, mais une vente plus récente est arrivée : rien à faire. */
  sansSuite: string[]
}

function phrase(manquantes: Veille['manquantes']): string {
  const avec = manquantes.filter((v) => v.client).length
  const sans = manquantes.length - avec
  const phrases = [
    avec > 0 && `${avec} vente(s) avec client jamais reçue(s) par la cagnotte. Prévenir Gestion, puis ajouter une note à la commande dans Shopify pour la créditer.`,
    sans > 0 && `${sans} vente(s) sans client jamais reçue(s), et aucune vente plus récente n'est arrivée. Rien à créditer, mais prévenir Gestion : les alertes de Shopify n'arrivent peut-être plus.`,
  ].filter(Boolean)
  return phrases.length > 0 ? `ALERTE : ${phrases.join(' ')}` : 'ok'
}

export async function ventesManquantes(client: SupabaseClient, maintenant = new Date()): Promise<Veille> {
  const alertes = await assurerAlertesVente().catch((err) => `impossible : ${err instanceof Error ? err.message.slice(0, 200) : 'erreur'}`)
  const etats = typeof alertes === 'string' ? [alertes] : [alertes.paiement, alertes.maj]
  const depuis = new Date(Math.max(maintenant.getTime() - FENETRE_MS, Date.parse(OUVERTE_LE)))
  const { shop, orders } = await shopifyAdminFetch<{ shop: { id: string }; orders: { nodes: Vente[] } }>(VENTES, {
    q: `created_at:>='${depuis.toISOString()}'`,
  })
  const ventes = orders.nodes.filter((v) => {
    const le = Date.parse(v.processedAt)
    return !v.test && !v.cancelledAt && PAYEES.has(v.displayFinancialStatus ?? '') && le >= depuis.getTime()
  })
  const refs = ventes.map((v) => v.id.split('/').pop() as string)
  let connues = new Set<string>()
  if (refs.length > 0) {
    const { data, error } = await client.from('loyalty_order_outcomes').select('order_ref').in('order_ref', refs)
    if (error) throw new Error(`[veille] ventes connues : ${error.message}`)
    connues = new Set(((data ?? []) as { order_ref: string }[]).map((l) => l.order_ref))
  }
  const enRetard = ventes.filter((v) => maintenant.getTime() - Date.parse(v.processedAt) >= RETARD_MS)
  const recue = (v: Vente) => connues.has(v.id.split('/').pop() as string)
  const derniereRecue = Math.max(0, ...ventes.filter(recue).map((v) => Date.parse(v.processedAt)))
  const perdues = enRetard.filter((v) => !recue(v))
  const sansSuite = perdues.filter((v) => v.customer === null && derniereRecue > Date.parse(v.processedAt))
  const manquantes = perdues
    .filter((v) => !sansSuite.includes(v))
    .map((v) => ({ vente: v.name, heure: v.processedAt, client: v.customer !== null }))
  const veille: Veille = {
    le: maintenant.toISOString(),
    etat: etats.some((e) => e.startsWith('impossible'))
      ? 'ALERTE : les alertes de vente de Shopify ne peuvent pas être contrôlées ou recréées. Prévenir Gestion.'
      : phrase(manquantes),
    alertes,
    verifiees: enRetard.length,
    manquantes,
    sansSuite: sansSuite.map((v) => v.name),
  }
  const r = await shopifyAdminFetch<{ metafieldsSet: { userErrors: { message: string }[] } }>(ECRIRE, {
    m: [{ ownerId: shop.id, namespace: 'bodystart', key: 'cagnotte_ventes_manquantes', type: 'json', value: JSON.stringify(veille) }],
  })
  if (r.metafieldsSet.userErrors.length) throw new Error(r.metafieldsSet.userErrors[0].message)
  return veille
}
