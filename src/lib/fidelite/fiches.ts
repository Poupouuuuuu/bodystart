// Fiches Shopify et cagnottes. Au forfait Basic, le site ne peut pas lire le
// téléphone d'un client, mais il peut chercher une fiche PAR téléphone et lire
// son identifiant. Côté serveur, avec le client service_role.
import type { SupabaseClient } from '@supabase/supabase-js'
import { shopifyAdminFetch } from '@/lib/shopify/client'

const numeroDe = (gid: string) => gid.split('/').pop()!

/** Fiche Shopify qui porte ce numéro (E.164), ou null. */
export async function ficheParTelephone(e164: string): Promise<string | null> {
  const r = await shopifyAdminFetch<{ customerByIdentifier: { id: string } | null }>(
    'query FicheParTelephone($tel: String!) { customerByIdentifier(identifier: { phoneNumber: $tel }) { id } }',
    { tel: e164 }
  )
  return r.customerByIdentifier?.id ?? null
}

/** Cagnotte rattachée à cette fiche Shopify, compte en ligne ou fiche de caisse. */
export async function cagnotteDeLaFiche<T extends object>(client: SupabaseClient, gid: string, colonnes: string): Promise<T | null> {
  for (const [colonne, valeurs] of [
    ['shopify_customer_id', [gid, numeroDe(gid)]],
    ['shopify_caisse_id', [gid]],
  ] as const) {
    const { data, error } = await client.from('loyalty_customers').select(colonnes).in(colonne, [...valeurs]).limit(1).maybeSingle()
    if (error) throw new Error(`[fiches] ${error.message}`)
    if (data) return data as unknown as T
  }
  return null
}

/** Cagnotte d'un numéro : la sienne, sinon celle de la fiche Shopify qui le porte (cagnotte née en caisse). */
export async function cagnotteParTelephone<T extends object>(client: SupabaseClient, e164: string, colonnes: string): Promise<T | null> {
  const { data, error } = await client.from('loyalty_customers').select(colonnes).eq('phone', e164).maybeSingle()
  if (error) throw new Error(`[fiches] ${error.message}`)
  if (data) return data as unknown as T
  const gid = await ficheParTelephone(e164)
  return gid ? cagnotteDeLaFiche<T>(client, gid, colonnes) : null
}

const PAR_LOT = 50
const PAGE = 1000
/** Écritures en même temps. Une par une, le premier passage (23/12/2026) n'a relié que 900 membres en 40 s. */
const EN_PARALLELE = 10
/** Au plus un lot par seconde : la moitié du débit Shopify (100 points par seconde) reste aux ventes. */
const RYTHME_MS = 1000

/**
 * Anciens membres, connus par leur numéro : note la fiche Shopify qui le porte,
 * pour que la caisse les reconnaisse. Chaque nuit, même cagnotte fermée, et par
 * /api/fidelite/reprise en journée. Rejouable ; un numéro sans fiche est
 * recherché de nouveau la nuit suivante. S'arrête à l'échéance donnée.
 */
export async function relierAnciens(client: SupabaseClient, echeance = Date.now() + 40_000): Promise<{ vus: number; relies: number; fini: boolean }> {
  let apres = '00000000-0000-0000-0000-000000000000'
  let vus = 0
  let relies = 0
  let debut = 0
  for (;;) {
    const { data, error } = await client
      .from('loyalty_customers')
      .select('id, phone')
      .like('phone', '+%')
      .is('shopify_caisse_id', null)
      .is('anonymized_at', null)
      .gt('id', apres)
      .order('id')
      .limit(PAGE)
    if (error) throw new Error(`[fiches] ${error.message}`)
    const membres = (data ?? []) as { id: string; phone: string }[]
    for (let i = 0; i < membres.length; i += PAR_LOT) {
      if (Date.now() > echeance) return { vus, relies, fini: false }
      if (vus > 0) await new Promise((r) => setTimeout(r, debut + RYTHME_MS - Date.now()))
      debut = Date.now()
      const lot = membres.slice(i, i + PAR_LOT)
      const fiches = await shopifyAdminFetch<Record<string, { id: string } | null>>(
        `query FichesParTelephone(${lot.map((_, k) => `$t${k}: String!`).join(', ')}) { ${lot
          .map((_, k) => `f${k}: customerByIdentifier(identifier: { phoneNumber: $t${k} }) { id }`)
          .join(' ')} }`,
        Object.fromEntries(lot.map((m, k) => [`t${k}`, m.phone]))
      )
      const trouvees = lot.flatMap((m, k) => (fiches[`f${k}`] ? [{ id: m.id, gid: fiches[`f${k}`]!.id }] : []))
      for (let j = 0; j < trouvees.length; j += EN_PARALLELE) {
        const faits = await Promise.all(
          trouvees.slice(j, j + EN_PARALLELE).map(async (t) => {
            // bon_max_cents à -1 : les étiquettes de bons partiront aussi sur cette fiche.
            const { error: e } = await client.from('loyalty_customers').update({ shopify_caisse_id: t.gid, bon_max_cents: -1 }).eq('id', t.id).is('shopify_caisse_id', null)
            // Fiche déjà notée sur une autre cagnotte : on ne touche à rien.
            if (e && e.code !== '23505') throw new Error(`[fiches] ${e.message}`)
            return !e
          })
        )
        relies += faits.filter(Boolean).length
      }
      vus += lot.length
    }
    if (membres.length < PAGE) return { vus, relies, fini: true }
    apres = membres[membres.length - 1].id
  }
}
