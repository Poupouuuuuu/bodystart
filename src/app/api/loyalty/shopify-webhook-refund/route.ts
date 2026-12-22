/**
 * NOTE TOPIC (2026-06-11) : « orders/refunded » n'est PAS un topic Shopify.
 * Ce endpoint est abonné au topic ORDERS_UPDATED (webhook créé via Admin API
 * sous l'app du site) : le payload est la commande complète ; on n'agit que
 * si financial_status === 'refunded' (remboursement TOTAL), et
 * revoke_referral_reward est idempotent → le bruit d'orders/updated est sans effet.
 *
 * POST /api/loyalty/shopify-webhook-refund
 *
 * Webhook Shopify orders/refunded → révocation de la commission parrain.
 *
 * Règle (spec §4) : on ne révoque que sur remboursement TOTAL
 * (financial_status = 'refunded'). Les remboursements PARTIELS
 * ('partially_refunded') sont ignorés (choix le plus simple, documenté).
 *
 * Flow :
 *   1. RAW body + HMAC SHA256 → 401 si invalide.
 *   2. Moteur de la carte de fidélité actif (moteurActif(), production
 *      seulement) : remboursements, partiels compris, et annulation passent
 *      dans traiterRetoursCommande (idempotent par id de remboursement),
 *      résultat ajouté sous « moteur ». Coupé : cette étape n'existe pas et
 *      la route fait exactement ce qu'elle faisait.
 *      Avant eux : une vente passée sans client, associée à un client dans les
 *      30 jours, est créditée (rattraperCommande).
 *   3. financial_status !== 'refunded' → skip 200.
 *   4. revoke_referral_reward(order_id) : débite le parrain (plancher 0),
 *      passe la referral_rewards en 'revoked'. Idempotent (already_revoked).
 *      Les quatre leviers de l'ancien moteur restent appelés moteur actif :
 *      ils ne trouvent rien pour une commande payée après la bascule, et
 *      traitent les commandes (et les codes cagnotte) d'avant.
 */
import { NextResponse } from 'next/server'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'
import { verifyShopifyHmac } from '@/lib/loyalty/verify-hmac'
import { revokeReferralReward, reverseLoyaltySpend } from '@/lib/loyalty/revoke'
import { revokeAmbassadorCommission } from '@/lib/loyalty/ambassador'
import { reverseAmbassadorSpend } from '@/lib/loyalty/ambassador-redemption'
import { rattrapable, rattraperCommande, type CommandeModifiee } from '@/lib/fidelite/commande-payee'
import { commandeDEssai, venteDEssai } from '@/lib/fidelite/essai'
import { noterAlerte, noterRefus, presence, texteErreur } from '@/lib/fidelite/journal'
import { moteurActif } from '@/lib/fidelite/moteur'
import { reprendreVente } from '@/lib/partenaires/ventes'
import { traiterRetoursCommande, type CommandeAvecRetours, type ResultatRetours } from '@/lib/fidelite/retours-commande'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(req: Request) {
  const rawBody = await req.text()
  const hmacHeader = req.headers.get('x-shopify-hmac-sha256')
  const secret = process.env.SHOPIFY_WEBHOOK_SECRET

  if (!secret) {
    console.error('[loyalty refund webhook] SHOPIFY_WEBHOOK_SECRET non configuré')
    return NextResponse.json({ error: 'webhook_not_configured' }, { status: 500 })
  }
  if (!verifyShopifyHmac({ rawBody, hmacHeader, secret })) {
    noterRefus('maj')
    return NextResponse.json({ error: 'invalid_hmac' }, { status: 401 })
  }

  let payload: CommandeAvecRetours & CommandeModifiee
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'parse_error' }, { status: 400 })
  }

  const orderId = payload?.id != null ? String(payload.id) : null
  if (!orderId) {
    return NextResponse.json({ ok: true, skip_reason: 'no_order_id' })
  }

  // Carte de fidélité (moteur du 31/10) : remboursements partiels compris.
  let moteur: ResultatRetours | null = null
  // Fermée : seulement pour la fiche de l'essai en caisse, ou une commande déjà passée par lui.
  const actif = moteurActif()
  const essai = !actif && rattrapable(payload) && (await venteDEssai(payload))
  if (actif || essai || (await commandeDEssai(getLoyaltyAdminClient, orderId))) {
    try {
      const rattrapage = actif || essai ? await rattraperCommande(getLoyaltyAdminClient(), payload, essai) : null
      moteur = await traiterRetoursCommande(getLoyaltyAdminClient(), payload)
      if (actif) await reprendreVente(getLoyaltyAdminClient(), payload)
      noterAlerte('maj', { commande: orderId, ...presence(payload), essai: true, resultat: `rattrapage ${rattrapage?.issue ?? 'aucun'}, retours ${moteur.issue}` })
    } catch (err) {
      noterAlerte('maj', { commande: orderId, ...presence(payload), essai: true, resultat: texteErreur(err) })
      console.error('[loyalty refund webhook] moteur error:', err)
      return NextResponse.json(
        { error: 'moteur_failed', detail: err instanceof Error ? err.message : 'unknown' },
        { status: 500 }
      )
    }
  }
  if (!moteur) noterAlerte('maj', { commande: orderId, ...presence(payload), essai: false, resultat: 'ancien moteur' })
  const avecMoteur = moteur ? { moteur } : {}
  // Commande du nouveau programme : l'ancien moteur la retrouverait par son id
  // et reprendrait une deuxième fois la commission et le bon.
  const dejaRepris = moteur?.issue === 'traite' || moteur?.issue === 'deja_traite'

  const financialStatus = String(payload?.financial_status ?? '')
  if (financialStatus !== 'refunded') {
    return NextResponse.json({
      ok: true,
      skip_reason: 'not_total_refund',
      financial_status: financialStatus,
      order_ref: orderId,
      ...avecMoteur,
    })
  }

  try {
    const supabase = getLoyaltyAdminClient()
    // Reprise sur les QUATRE leviers — chacun idempotent et keyé par order id :
    //  - revokeReferralReward      : commission parrain (débit parrain)
    //  - revokeAmbassadorCommission: commission ambassadeur (débit ambassadeur)
    //  - reverseAmbassadorSpend    : dépense de cagnotte ambassadeur (re-crédit)
    //  - reverseLoyaltySpend       : dépense de cagnotte FIDÉLITÉ (re-crédit
    //    acheteur, 00017) — asymétrie corrigée : le client qui payait avec sa
    //    cagnotte puis était remboursé perdait ce montant définitivement.
    // NB : commission parrain ET dépense fidélité peuvent coexister sur la
    // même commande (le filleul a payé avec sa cagnotte + code parrain lié).
    const [referral, ambassador, ambassadorSpend, loyaltySpend] = await Promise.all([
      dejaRepris ? null : revokeReferralReward(supabase, orderId),
      revokeAmbassadorCommission(supabase, orderId),
      reverseAmbassadorSpend(supabase, orderId),
      dejaRepris ? null : reverseLoyaltySpend(supabase, orderId),
    ])
    return NextResponse.json({
      ok: true,
      result: referral,
      ambassador,
      ambassador_spend: ambassadorSpend,
      loyalty_spend: loyaltySpend,
      ...avecMoteur,
    })
  } catch (err) {
    console.error('[loyalty refund webhook] revoke error:', err)
    return NextResponse.json(
      { error: 'revoke_failed', detail: err instanceof Error ? err.message : 'unknown' },
      { status: 500 }
    )
  }
}
