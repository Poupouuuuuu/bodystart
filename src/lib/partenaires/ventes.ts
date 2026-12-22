// Commission d'un partenaire sur une commande Shopify, à côté de la cagnotte du
// client : les deux se créditent. Rejouable, comme le reste du moteur.
import type { SupabaseClient } from '@supabase/supabase-js'
import { baseDeCagnotte, payeeEnCarteCadeau } from '@/lib/fidelite/base-commande'
import { synchroniserBons } from '@/lib/fidelite/bons'
import { instantDeVente, type CommandePayee } from '@/lib/fidelite/commande-payee'
import { planRetours, type CommandeAvecRetours } from '@/lib/fidelite/retours-commande'
import { lireTransactionsCommande } from '@/lib/fidelite/transactions-commande'
import { PARTENAIRES_OUVERTS } from './ouverture'

const numero = (id: unknown) => (id === null || id === undefined || id === '' ? null : (String(id).split('/').pop() ?? null))

type Membre = { shopify_customer_id: string | null; shopify_caisse_id: string | null }

export type ResultatVente = { issue: 'ferme' | 'sans_code' | 'propre_achat' | 'creditee' | 'deja_vue' | 'inactif'; commissionCents?: number; tauxBp?: number }

export async function crediterVente(client: SupabaseClient, commande: CommandePayee): Promise<ResultatVente> {
  if (!PARTENAIRES_OUVERTS) return { issue: 'ferme' }
  const codes = (commande.discount_codes ?? []).map((d) => d?.code?.trim().toUpperCase() ?? '').filter(Boolean)
  if (codes.length === 0) return { issue: 'sans_code' }
  const { data, error } = await client.from('partenaires').select('id, customer_id').in('code', codes).in('statut', ['actif', 'pause']).limit(1).maybeSingle()
  if (error) throw new Error(`[partenaires] recherche du code : ${error.message}`)
  const p = data as { id: string; customer_id: string | null } | null
  if (!p?.customer_id) return { issue: 'sans_code' }

  // Son propre achat, reconnu par ses fiches Shopify : le site ne reçoit ni e-mail ni téléphone.
  const acheteur = numero(commande.customer?.id)
  if (acheteur) {
    const { data: m, error: e } = await client.from('loyalty_customers').select('shopify_customer_id, shopify_caisse_id').eq('id', p.customer_id).maybeSingle()
    if (e) throw new Error(`[partenaires] fiche du partenaire : ${e.message}`)
    const siennes = m as Membre | null
    if ([siennes?.shopify_customer_id, siennes?.shopify_caisse_id].some((x) => numero(x) === acheteur)) return { issue: 'propre_achat' }
  }

  const orderRef = String(commande.id)
  const { baseCents } = baseDeCagnotte(commande, payeeEnCarteCadeau(commande) ? await lireTransactionsCommande(orderRef) : null)
  const { data: r, error: e2 } = await client.rpc('partenaire_crediter', {
    p_partenaire_id: p.id,
    p_order_ref: orderRef,
    p_base_cents: baseCents,
    p_le: instantDeVente(commande).toISOString(),
    p_canal: commande.source_name === 'pos' ? 'in_store' : 'online',
  })
  if (e2) throw new Error(`[partenaires] crédit de ${orderRef} : ${e2.message}`)
  const v = r as { credite: boolean; raison?: 'deja_vue' | 'inactif'; taux_bp?: number; commission_cents?: number }
  if (!v.credite) return { issue: v.raison ?? 'inactif' }
  await synchroniserBons(client, [p.customer_id])
  return { issue: 'creditee', commissionCents: v.commission_cents, tauxBp: v.taux_bp }
}

/** Remboursement ou annulation : la commission suit, au prorata. */
export async function reprendreVente(client: SupabaseClient, commande: CommandeAvecRetours): Promise<number> {
  if (!PARTENAIRES_OUVERTS) return 0
  const plan = planRetours(commande)
  const cumul = plan?.etapes.at(-1)?.produitsRembourseCumulCents ?? 0
  if (!plan || cumul === 0) return 0
  const { data, error } = await client.rpc('partenaire_retour', { p_order_ref: plan.orderRef, p_rembourse_cents: cumul })
  if (error) throw new Error(`[partenaires] retour de ${plan.orderRef} : ${error.message}`)
  const r = data as { repris_cents: number; customer_id?: string }
  if (r.repris_cents > 0 && r.customer_id) await synchroniserBons(client, [r.customer_id])
  return r.repris_cents
}
