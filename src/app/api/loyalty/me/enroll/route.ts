/**
 * POST /api/loyalty/me/enroll
 *
 * Inscrit un client Shopify connecte au programme loyalty.
 * Auth via cookie body-start-customer-token.
 *
 * Body : { phone: string (E.164 ou format francais normalisable) }
 * Reponse 200 : { ok, customer: { id, referralCode, loyaltyBalanceCents } }
 * Reponse 409 : { error: 'phone_refused' }, numero a verifier en boutique.
 */
import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { estApercu, refusApercu } from '@/lib/apercu'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'
import { resolveLoyaltyForSession } from '@/lib/loyalty/session'
import { normalizeToE164 } from '@/lib/loyalty/phone'
import { isValidReferralCode } from '@/lib/loyalty/calculate'
import { numeroAutorise } from '@/lib/loyalty/limite-numero'
import { ecrireTelephone } from '@/lib/fidelite/bons'
import { rattraperSansBloquer } from '@/lib/fidelite/avant-activation'
import { adherer } from '@/lib/fidelite/moteur'
import { cagnotteDeLaFiche, ficheParTelephone } from '@/lib/fidelite/fiches'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { retrouverParEmail } from '@/lib/fidelite/retrouver'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import { parrainPermis } from '@/lib/partenaires/programme'
import { createLoyaltyCustomer } from '@/lib/loyalty/upsert-customer'
import { ensureReferralCodeShopify } from '@/lib/loyalty/referral-shopify'
import { updateCustomerPhoneServer } from '@/lib/shopify/customer-server'

const SHOPIFY_TOKEN_COOKIE = 'body-start-customer-token'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const BodySchema = z.object({
  phone: z.string().min(5).max(32),
  // Code parrain capturé (cookie bs_referral). Optionnel ; validé ci-dessous.
  referredByCode: z.string().trim().max(20).optional().nullable(),
  accord: z.boolean().optional(),
  /** Code tapé par le client (et non repris d'un lien) : on lui dit s'il n'existe pas. */
  codeSaisi: z.boolean().optional(),
})

export async function POST(req: NextRequest) {
  if (estApercu()) return refusApercu()
  const session = await resolveLoyaltyForSession()
  if (session.state === 'logged_out') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (session.state === 'enrolled') {
    return NextResponse.json({ error: 'already_enrolled' }, { status: 409 })
  }

  if (!(await numeroAutorise(req, session.shopify.id))) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 })
  }

  let parsed: z.infer<typeof BodySchema>
  try {
    const body = await req.json()
    parsed = BodySchema.parse(body)
  } catch (err) {
    return NextResponse.json(
      { error: 'invalid_body', detail: err instanceof Error ? err.message : 'parse error' },
      { status: 400 }
    )
  }

  // Nouvelle cagnotte : l'accord est exigé ici aussi, et daté (accord_le).
  if (CAGNOTTE_OUVERTE && parsed.accord !== true) {
    return NextResponse.json({ error: 'accord' }, { status: 400 })
  }

  const e164 = normalizeToE164(parsed.phone)
  if (!e164) {
    return NextResponse.json({ error: 'invalid_phone' }, { status: 400 })
  }

  try {
    // Code parrain : on ne lie que si le format est valide (anti-injection).
    // L'auto-parrainage est impossible ici (le client n'a pas encore de code).
    const admin = getLoyaltyAdminClient()
    const valide = parsed.referredByCode && isValidReferralCode(parsed.referredByCode) ? parsed.referredByCode : null
    const referredByCode = PARTENAIRES_OUVERTS ? await parrainPermis(admin, valide) : valide
    if (CAGNOTTE_OUVERTE && parsed.codeSaisi) {
      const { data: parrain } = referredByCode
        ? await admin.from('loyalty_customers').select('id').eq('referral_code', referredByCode).maybeSingle()
        : { data: null }
      if (!parrain) return NextResponse.json({ error: 'code_parrain' }, { status: 400 })
    }
    // Numéro d'une cagnotte née en caisse : retrouvée si le client l'a ouverte sur /caisse
    // avec l'e-mail de ce compte, sinon avec son ticket (me/ticket).
    if (CAGNOTTE_OUVERTE) {
      const commandesAjoutees = await retrouverParEmail(admin, session.shopify, e164)
      if (commandesAjoutees !== null) return NextResponse.json({ ok: true, retrouvee: true, commandesAjoutees })
      const fiche = await ficheParTelephone(e164)
      if (fiche && fiche !== session.shopify.id && (await cagnotteDeLaFiche<{ id: string }>(admin, fiche, 'id'))) {
        return NextResponse.json({ error: 'phone_refused' }, { status: 409 })
      }
    }
    const result = await createLoyaltyCustomer(admin, {
      phone: e164,
      firstName: session.shopify.firstName,
      email: session.shopify.email,
      shopifyCustomerId: session.shopify.id,
      referredByCode,
      source: 'online',
    })
    // Réponse unique, sans dire pourquoi (texte affiché : ActiverCagnotte).
    if (!result) return NextResponse.json({ error: 'phone_refused' }, { status: 409 })

    // Le code BS-XXXXX retourné doit être UTILISABLE au checkout : on crée le
    // code de réduction Shopify correspondant (best-effort, idempotent). Sans cet appel,
    // le filleul qui tape le code d'un parrain inscrit en ligne aurait un
    // « code invalide » au checkout.
    // Nouvelle cagnotte : le code parrain n'est plus une remise de 10 €.
    let commandesAjoutees = 0
    if (CAGNOTTE_OUVERTE) {
      await adherer(admin, result.id, 'site')
      // Le numéro sur la fiche Shopify : la caisse retrouve ce compte en le tapant.
      await ecrireTelephone(session.shopify.id, e164)
      // Commandes du site des 30 derniers jours, payées avant ce compte cagnotte.
      commandesAjoutees = await rattraperSansBloquer(admin, session.shopify.id, result.id)
    }
    else await ensureReferralCodeShopify(admin, result.id, result.referralCode, result.email)

    // Sync profil Shopify ← cagnotte : on écrit le numéro saisi à l'enrôlement
    // dans le profil client, pour qu'il n'y ait QU'UN seul numéro (best-effort).
    const token = (await cookies()).get(SHOPIFY_TOKEN_COOKIE)?.value
    if (token) await updateCustomerPhoneServer(token, e164)

    return NextResponse.json({
      ok: true,
      commandesAjoutees,
      customer: {
        id: result.id,
        referralCode: result.referralCode,
        loyaltyBalanceCents: result.loyaltyBalanceCents,
      },
    })
  } catch (err) {
    console.error('[me/enroll] error:', err)
    return NextResponse.json({ error: 'enroll_failed' }, { status: 500 })
  }
}
