// Étiquettes Shopify cagnotte-5, -10, -20 : elles ouvrent les bons BON5, BON10
// et BON20 (segments de l'admin). Le site les pose et les retire après chaque
// mouvement, sur le compte en ligne et sur la fiche de caisse ; le passage
// quotidien rattrape un oubli.
import type { SupabaseClient } from '@supabase/supabase-js'
import { shopifyAdminFetch } from '@/lib/shopify/client'
import { BONS, bonsPour } from './regles'

const ETIQUETTES = `mutation EtiquettesCagnotte($id: ID!, $poser: [String!]!, $retirer: [String!]!) {
  tagsAdd(id: $id, tags: $poser) { userErrors { message } }
  tagsRemove(id: $id, tags: $retirer) { userErrors { message } }
}`

interface Ligne {
  id: string
  shopify_customer_id: string | null
  shopify_caisse_id: string | null
  loyalty_balance_cents: number
  loyalty_debt_cents: number
  bon_max_cents: number
}

async function etiqueter(numero: string, poser: string[], retirer: string[]): Promise<void> {
  const r = await shopifyAdminFetch<Record<'tagsAdd' | 'tagsRemove', { userErrors: { message: string }[] }>>(ETIQUETTES, {
    id: `gid://shopify/Customer/${numero}`,
    poser,
    retirer,
  })
  const erreurs = [...r.tagsAdd.userErrors, ...r.tagsRemove.userErrors]
  if (erreurs.length) throw new Error(erreurs.map((e) => e.message).join(' | '))
}

const numeros = (comptes: (string | null)[]) => [...new Set(comptes.flatMap((c) => (c ? [c.split('/').pop()!] : [])))]

/** Départ du programme : ferme tous les bons. Un échec remonte, le départ attend. */
export async function retirerBons(comptes: (string | null)[]): Promise<void> {
  for (const numero of numeros(comptes)) await etiqueter(numero, [], BONS.map((b) => b.etiquette))
}

/** Une étiquette en retard ne fait jamais échouer un crédit : le passage quotidien recommence. */
export async function synchroniserBons(client: SupabaseClient, ids: (string | null | undefined)[]): Promise<number> {
  const uniques = [...new Set(ids.filter((i): i is string => !!i))]
  if (uniques.length === 0) return 0
  const { data, error } = await client
    .from('loyalty_customers')
    .select('id, shopify_customer_id, shopify_caisse_id, loyalty_balance_cents, loyalty_debt_cents, bon_max_cents')
    .in('id', uniques)
  if (error) throw new Error(`[bons] ${error.message}`)
  let faits = 0
  for (const l of (data ?? []) as Ligne[]) {
    const bons = bonsPour(l.loyalty_balance_cents - l.loyalty_debt_cents)
    const max = bons.at(-1)?.cents ?? 0
    const comptes = numeros([l.shopify_customer_id, l.shopify_caisse_id])
    if (max === l.bon_max_cents || comptes.length === 0) continue
    try {
      const poser = bons.map((b) => b.etiquette as string)
      const retirer = BONS.map((b) => b.etiquette as string).filter((e) => !poser.includes(e))
      for (const numero of comptes) await etiqueter(numero, poser, retirer)
      const { error: e } = await client.from('loyalty_customers').update({ bon_max_cents: max }).eq('id', l.id)
      if (e) throw new Error(e.message)
      faits++
    } catch (err) {
      console.error('[bons] étiquettes en retard pour une fiche :', err)
    }
  }
  return faits
}

/**
 * Numéro du membre sur sa fiche Shopify. Refusé si une autre fiche l'a déjà
 * (souvent celle de la caisse) : la vente suivante reliera les deux.
 */
export async function ecrireTelephone(gid: string, telephone: string): Promise<void> {
  try {
    const r = await shopifyAdminFetch<{ customerUpdate: { userErrors: { message: string }[] } }>(
      `mutation TelephoneCagnotte($input: CustomerInput!) { customerUpdate(input: $input) { userErrors { message } } }`,
      { input: { id: gid, phone: telephone } }
    )
    if (r.customerUpdate.userErrors.length) console.warn('[cagnotte] numéro non écrit sur la fiche Shopify :', r.customerUpdate.userErrors[0].message)
  } catch (err) {
    console.warn('[cagnotte] numéro non écrit sur la fiche Shopify :', err)
  }
}
