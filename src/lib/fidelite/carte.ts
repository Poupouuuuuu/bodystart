// Fiche de cagnotte d'un client : solde, dette, achats comptés, niveau. Côté
// serveur, avec le client service_role.
import type { SupabaseClient } from '@supabase/supabase-js'
import { jourDeParis } from './dates'
import { niveau, type Achat, type EtatNiveau } from './regles'

export interface Fiche {
  active: boolean
  tauxMinimumBp: number
  /** Solde utilisable, dette déduite ; jamais négatif. */
  soldeCents: number
  detteCents: number
  achats: Achat[]
}

/** Achats utiles au niveau : depuis le 1er janvier de l'année passée (un jour de marge pour Paris). */
export const debutUtile = (maintenant: Date) => new Date(Date.UTC(Number(jourDeParis(maintenant).slice(0, 4)) - 1, 0, 0))

/** Null si le client n'a pas de fiche dans le nouveau programme. */
export async function chargerFiche(client: SupabaseClient, customerId: string, maintenant: Date): Promise<Fiche | null> {
  const [carte, compte, achats] = await Promise.all([
    client.from('loyalty_cards').select('status, min_rate_bp').eq('customer_id', customerId).maybeSingle(),
    client.from('loyalty_customers').select('loyalty_balance_cents, loyalty_debt_cents').eq('id', customerId).maybeSingle(),
    client
      .from('loyalty_purchases')
      .select('eligible_cents, refunded_cents, purchased_at')
      .eq('customer_id', customerId)
      .gte('purchased_at', debutUtile(maintenant).toISOString()),
  ])
  for (const r of [carte, compte, achats]) if (r.error) throw new Error(`[chargerFiche] ${r.error.message}`)
  if (!carte.data || !compte.data) return null
  const { loyalty_balance_cents: solde, loyalty_debt_cents: dette } = compte.data as { loyalty_balance_cents: number; loyalty_debt_cents: number }
  return {
    active: carte.data.status === 'active',
    tauxMinimumBp: carte.data.min_rate_bp ?? 0,
    soldeCents: Math.max(0, solde - dette),
    detteCents: dette,
    achats: ((achats.data ?? []) as { eligible_cents: number; refunded_cents: number; purchased_at: string }[]).map((l) => ({
      le: new Date(l.purchased_at),
      montantCents: l.eligible_cents - l.refunded_cents,
    })),
  }
}

export const niveauDeLaFiche = (f: Fiche, maintenant: Date): EtatNiveau => niveau(f.achats, maintenant, f.tauxMinimumBp)
