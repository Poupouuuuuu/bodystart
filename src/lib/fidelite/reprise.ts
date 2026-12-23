// Le jour de l'ouverture : reprise des anciens soldes, étiquettes de bons des
// anciens membres, puis date de fin des codes BS-. Par petits pas, rejouables :
// /api/fidelite/reprise est rappelée jusqu'à « fini ».
import type { SupabaseClient } from '@supabase/supabase-js'
import { shopifyAdminFetch } from '@/lib/shopify/client'
import { synchroniserBons } from './bons'
import { mutationsFinCodesBs, planFinCodesBs, type NoeudRemise, REQUETE_CODES_REMISE } from './codes-bs'
import { bonsEnRetard, ouvrir } from './moteur'

/**
 * Date de fin des 2 678 codes BS- (31/03/2027). À passer à true après l'accord
 * de Gestion sur le comptage de `planCodesBs`, en journée.
 */
export const DATER_CODES_BS = false

const EN_PARALLELE = 4
/** Une fiche étiquetée coûte environ 20 points Shopify, sur 100 par seconde : on en laisse la moitié aux ventes. */
const RYTHME_MS = 1600

/** Bons des anciens membres : rend le nombre de fiches étiquetées et s'il en reste. */
export async function reprendreBons(client: SupabaseClient, echeance: number): Promise<{ etiquettes: number; fini: boolean }> {
  await ouvrir(client)
  // Moins de 5 € : aucun bon, et aucune étiquette n'a jamais été posée avant
  // l'ouverture. On le note en base, sans une demande à Shopify par membre.
  const { error } = await client.from('loyalty_customers').update({ bon_max_cents: 0 }).eq('bon_max_cents', -1).lt('loyalty_balance_cents', 500)
  if (error) throw new Error(`[reprise] ${error.message}`)
  let etiquettes = 0
  for (;;) {
    const ids = await bonsEnRetard(client) // 200 au plus
    if (ids.length === 0) return { etiquettes, fini: true }
    const avant = etiquettes
    for (let i = 0; i < ids.length; i += EN_PARALLELE) {
      if (Date.now() > echeance) return { etiquettes, fini: false }
      const debut = Date.now()
      const faits = await Promise.all(ids.slice(i, i + EN_PARALLELE).map((id) => synchroniserBons(client, [id])))
      etiquettes += faits.reduce((s, n) => s + n, 0)
      await new Promise((r) => setTimeout(r, debut + RYTHME_MS - Date.now()))
    }
    // Shopify refuse tout le lot (fiche supprimée, panne) : le passage quotidien reprendra.
    if (etiquettes === avant) return { etiquettes, fini: false }
  }
}

type Page = { discountNodes: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: NoeudRemise[] } }

/** Une page de 100 remises : compte les codes BS-, et pose leur date de fin si c'est permis. Ni titre ni e-mail en sortie. */
export async function pageCodesBs(apres: string | null, dater = DATER_CODES_BS) {
  const { discountNodes: page } = await shopifyAdminFetch<Page>(REQUETE_CODES_REMISE, { after: apres })
  const plan = planFinCodesBs(page.nodes)
  const refus: string[] = []
  let dates = 0
  if (dater) {
    for (const mutation of mutationsFinCodesBs(plan.aMettreAJour)) {
      const r = await shopifyAdminFetch<Record<string, { userErrors: { message: string }[] }>>(mutation)
      for (const x of Object.values(r)) {
        if (x.userErrors.length) refus.push(x.userErrors[0].message)
        else dates++
      }
    }
  }
  return {
    aDater: plan.aMettreAJour.length,
    dejaDates: plan.dejaAJour.length,
    anomalies: plan.aMettreAJour.filter((c) => c.anomalie).map((c) => ({ id: c.id, anomalie: c.anomalie })),
    aRegarder: plan.aRegarder.map((c) => c.id),
    dates,
    refus: refus.slice(0, 5),
    suite: page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null,
  }
}
