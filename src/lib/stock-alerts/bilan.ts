/**
 * Bilan des alertes « Me prévenir », pour Digital et Gestion : combien de
 * personnes attendent chaque variante, combien d'e-mails sont partis, et la
 * preuve que l'alerte de stock de Shopify arrive. Sans donnée personnelle.
 *
 * Métachamps boutique, json, invisibles de l'API Storefront, lisibles avec le
 * connecteur Shopify :
 * - `bodystart.alertes_stock` : écrit chaque matin par le cron (sweep) ;
 * - `bodystart.alertes_stock_webhook` : dernière alerte reçue et dernière
 *   refusée (signature). Shopify appelle à chaque mouvement de stock : une
 *   écriture par jour au plus, retenue dans Upstash.
 * Ne lève jamais. Production seulement.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { after } from 'next/server'
import { shopifyAdminFetch } from '@/lib/shopify/client'
import { displayVariantTitle, gidToNumericId, isValidVariantGid } from './core'

export interface Bilan {
  le: string
  /** Les plus attendues d'abord. Titres du jour de l'inscription. */
  attente: { id: string; produit: string; variante: string | null; personnes: number }[]
  attenteTotal: number
  emailsEnvoyes: number
  dernierEnvoi: string | null
}

const PAGE = 1000

/** Lignes en attente, page par page : Supabase en rend 1000 au plus. */
type LigneAttente = { variant_id: string; product_title: string; variant_title: string | null }
async function lireAttente(client: SupabaseClient): Promise<LigneAttente[]> {
  const lignes: LigneAttente[] = []
  for (let debut = 0; ; debut += PAGE) {
    const { data, error } = await client.from('stock_alerts').select('variant_id, product_title, variant_title').is('notified_at', null).order('id').range(debut, debut + PAGE - 1)
    if (error) throw new Error(error.message)
    lignes.push(...((data ?? []) as LigneAttente[]))
    if ((data ?? []).length < PAGE) return lignes
  }
}

export async function calculerBilan(client: SupabaseClient, maintenant = new Date()): Promise<Bilan> {
  const [lignes, envoyes, dernier] = await Promise.all([
    lireAttente(client),
    client.from('stock_alerts').select('id', { count: 'exact', head: true }).not('notified_at', 'is', null),
    client.from('stock_alerts').select('notified_at').not('notified_at', 'is', null).order('notified_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  for (const r of [envoyes, dernier]) if (r.error) throw new Error(r.error.message)
  const parVariante = new Map<string, Bilan['attente'][number]>()
  for (const l of lignes) {
    if (!isValidVariantGid(l.variant_id)) continue
    const id = gidToNumericId(l.variant_id)
    const v = parVariante.get(id) ?? { id, produit: l.product_title, variante: displayVariantTitle(l.variant_title), personnes: 0 }
    v.personnes++
    parVariante.set(id, v)
  }
  return {
    le: maintenant.toISOString(),
    attente: [...parVariante.values()].sort((a, b) => b.personnes - a.personnes || a.produit.localeCompare(b.produit, 'fr')),
    attenteTotal: lignes.length,
    emailsEnvoyes: envoyes.count ?? 0,
    dernierEnvoi: (dernier.data as { notified_at: string } | null)?.notified_at ?? null,
  }
}

async function ecrire(key: string, value: object): Promise<void> {
  const { shop } = await shopifyAdminFetch<{ shop: { id: string } }>('query BoutiqueId { shop { id } }')
  const r = await shopifyAdminFetch<{ metafieldsSet: { userErrors: { message: string }[] } }>(
    'mutation AlertesStock($metafields: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $metafields) { userErrors { message } } }',
    { metafields: [{ ownerId: shop.id, namespace: 'bodystart', key, type: 'json', value: JSON.stringify(value) }] }
  )
  if (r.metafieldsSet.userErrors.length) throw new Error(r.metafieldsSet.userErrors[0].message)
}

export async function publierBilan(client: SupabaseClient): Promise<void> {
  if (process.env.VERCEL_ENV !== 'production') return
  try {
    await ecrire('alertes_stock', await calculerBilan(client))
  } catch (err) {
    console.warn('[stock-alert] bilan non écrit :', err)
  }
}

const configure = !!process.env.UPSTASH_REDIS_REST_URL && !process.env.UPSTASH_REDIS_REST_URL.includes('xxx')
const CLE = { recue: 'alertes-stock:recue', refusee: 'alertes-stock:refusee' }
const JOUR_S = 24 * 60 * 60

/** Une alerte de stock est arrivée de Shopify, ou sa signature a été refusée. Après la réponse, une écriture par jour. */
export function noterWebhook(etat: keyof typeof CLE): void {
  if (process.env.VERCEL_ENV !== 'production' || !configure) return
  const run = async () => {
    try {
      const redis = (await import('@upstash/redis')).Redis.fromEnv()
      if (!(await redis.set(CLE[etat], new Date().toISOString(), { nx: true, ex: JOUR_S }))) return
      const [recue, refusee] = await redis.mget(CLE.recue, CLE.refusee)
      await ecrire('alertes_stock_webhook', { derniereRecue: recue ?? null, derniereRefusee: refusee ?? null })
    } catch (err) {
      console.warn('[stock-alert] preuve du webhook non écrite :', err)
    }
  }
  try {
    after(run)
  } catch {
    void run()
  }
}
