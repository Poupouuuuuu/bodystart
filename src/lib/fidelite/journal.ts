// Journal des alertes Shopify de la cagnotte : on n'a pas accès aux journaux
// Vercel, et une alerte qui n'arrive pas ne laisse aucune
// trace (essai en caisse du 22/12/2026). Les 30 dernières de chaque sujet, dans
// le métachamp boutique `bodystart.cagnotte_alertes_<sujet>` (json, invisible de
// l'API Storefront), lisible avec le connecteur Shopify. Un métachamp par sujet :
// paiement et mise à jour arrivent à la même seconde. Les refus aussi, dans le
// leur : un refus écrit en même temps effaçait la vraie vente (23/12/2026).
//
// Aucune donnée personnelle : présence du client et de son numéro, jamais leur
// valeur. Écrit après la réponse ; ne lève jamais. Production seulement.
import { after } from 'next/server'
import { nettoyer } from '@/lib/jeu-roue/journal'
import { shopifyAdminFetch } from '@/lib/shopify/client'

export type SujetAlerte = 'paiement' | 'maj' | 'anciens' | 'refus' | 'caisse'

export interface Alerte {
  /** Id Shopify de la commande ; absent si la signature est refusée. */
  commande?: string
  client?: boolean
  telephone?: boolean
  essai?: boolean
  resultat: string
}

const MAX = 30
const ENTRE_REFUS_MS = 5 * 60_000
let dernierRefus = 0

async function ecrire(sujet: SujetAlerte, alerte: Alerte & { t: string }): Promise<void> {
  const key = `cagnotte_alertes_${sujet}`
  try {
    const { shop } = await shopifyAdminFetch<{ shop: { id: string; metafield: { value: string } | null } }>(
      'query AlertesCagnotte($key: String!) { shop { id metafield(namespace: "bodystart", key: $key) { value } } }',
      { key }
    )
    let avant: unknown = []
    try {
      avant = JSON.parse(shop.metafield?.value ?? '[]')
    } catch {
      avant = []
    }
    const value = JSON.stringify([alerte, ...(Array.isArray(avant) ? avant : [])].slice(0, MAX))
    const r = await shopifyAdminFetch<{ metafieldsSet: { userErrors: { message: string }[] } }>(
      'mutation AlertesCagnotteSet($metafields: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $metafields) { userErrors { message } } }',
      { metafields: [{ ownerId: shop.id, namespace: 'bodystart', key, type: 'json', value }] }
    )
    if (r.metafieldsSet.userErrors.length) console.warn('[cagnotte] journal refusé :', r.metafieldsSet.userErrors[0].message)
  } catch (err) {
    console.warn('[cagnotte] journal impossible :', err)
  }
}

export function noterAlerte(sujet: SujetAlerte, alerte: Alerte): void {
  if (process.env.VERCEL_ENV !== 'production') return
  const entree = { t: new Date().toISOString(), ...alerte, resultat: nettoyer(alerte.resultat) }
  try {
    after(() => ecrire(sujet, entree))
  } catch {
    void ecrire(sujet, entree)
  }
}

/** Signature refusée : au plus une note toutes les cinq minutes, l'adresse est publique. */
export function noterRefus(sujet: 'paiement' | 'maj'): void {
  if (Date.now() - dernierRefus < ENTRE_REFUS_MS) return
  dernierRefus = Date.now()
  noterAlerte('refus', { resultat: `signature refusée, ${sujet}` })
}

export const texteErreur = (err: unknown) => `erreur : ${err instanceof Error ? err.message : 'inconnue'}`

export const presence = (c: { customer?: { id?: unknown; phone?: string | null; default_address?: { phone?: string | null } | null } | null }) => ({
  client: !!c.customer?.id,
  telephone: !!(c.customer?.phone || c.customer?.default_address?.phone),
})
