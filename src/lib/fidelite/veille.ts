// Ventes que le site n'a jamais reçues (Gestion, 24/12/2026). Une alerte Shopify
// qui disparaît ne laisse aucune trace : ce matin-là, la cagnotte ne créditait plus
// rien et personne ne le voyait. Toutes les heures, les deux alertes de vente sont
// recréées si elles manquent (alertes-vente.ts), puis les ventes payées depuis
// deux jours sont comparées à celles que la cagnotte connaît.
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
  manquantes: { vente: string; heure: string; client: boolean }[]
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
    return !v.test && !v.cancelledAt && PAYEES.has(v.displayFinancialStatus ?? '') && le >= depuis.getTime() && maintenant.getTime() - le >= RETARD_MS
  })
  const refs = ventes.map((v) => v.id.split('/').pop() as string)
  let connues = new Set<string>()
  if (refs.length > 0) {
    const { data, error } = await client.from('loyalty_order_outcomes').select('order_ref').in('order_ref', refs)
    if (error) throw new Error(`[veille] ventes connues : ${error.message}`)
    connues = new Set(((data ?? []) as { order_ref: string }[]).map((l) => l.order_ref))
  }
  const manquantes = ventes
    .filter((_, i) => !connues.has(refs[i]))
    .map((v) => ({ vente: v.name, heure: v.processedAt, client: v.customer !== null }))
  const veille: Veille = {
    le: maintenant.toISOString(),
    etat: etats.some((e) => e.startsWith('impossible'))
      ? 'ALERTE : les alertes de vente de Shopify ne peuvent pas être contrôlées ou recréées. Prévenir Gestion.'
      : manquantes.length > 0
        ? `ALERTE : ${manquantes.length} vente(s) jamais reçue(s) par la cagnotte. Prévenir Gestion, puis ajouter une note à la commande dans Shopify pour la rattraper.`
        : 'ok',
    alertes,
    verifiees: ventes.length,
    manquantes,
  }
  const r = await shopifyAdminFetch<{ metafieldsSet: { userErrors: { message: string }[] } }>(ECRIRE, {
    m: [{ ownerId: shop.id, namespace: 'bodystart', key: 'cagnotte_ventes_manquantes', type: 'json', value: JSON.stringify(veille) }],
  })
  if (r.metafieldsSet.userErrors.length) throw new Error(r.metafieldsSet.userErrors[0].message)
  return veille
}
