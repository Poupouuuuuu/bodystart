import { NextResponse } from 'next/server'
import { acheteursRecents, synchroniserBons, synchroniserDiamant } from '@/lib/fidelite/bons'
import { jourDeParis } from '@/lib/fidelite/dates'
import { retirerAnciennesAlertes } from '@/lib/fidelite/anciennes-alertes'
import { relierAnciens } from '@/lib/fidelite/fiches'
import { noterAlerte, texteErreur } from '@/lib/fidelite/journal'
import { anonymiserInactifs, bonsEnRetard, expirerCagnottes, moteurActif, ouvrir, releve } from '@/lib/fidelite/moteur'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import { mettreEnPause, purger } from '@/lib/partenaires/programme'
import { isAuthorizedCron } from '@/lib/stock-alerts/core'

// ============================================================
// GET /api/fidelite/quotidien : cron Vercel quotidien (vercel.json), 23 h 15 UTC,
// donc après minuit à Paris. L'heure n'est pas garantie : le premier passage,
// le 23/12/2026, est parti à 1 h 03.
// ============================================================
// 1. Expiration des lots de cagnotte arrivés à échéance (chaque opération le
//    fait aussi pour son client ; le cron tient les soldes affichés à jour).
// 2. Anonymisation des membres sans achat depuis 3 ans (durée annoncée dans le
//    texte de confidentialité de la carte).
//
// 3. Relevé gardé chaque lundi et au 31/12 (écrit dans la nuit, juste avant
//    l'expiration). 4. Étiquettes de bons et du cadeau Diamant en retard.
// 5. Partenaires, une fois ouverts : pause d'un code sans vente depuis 6 mois,
//    coordonnées effacées 5 ans après la fin d'un partenariat.
//
// Cagnotte fermée : seulement le lien entre les anciens membres et leur fiche
// Shopify (lib/fidelite/fiches), et le retrait des alertes de commande créées par
// l'application en juin 2026. Hors production : rien.
//
// Auth : « Authorization: Bearer <CRON_SECRET> », refus sans secret (fail closed).

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(req: Request) {
  if (!isAuthorizedCron(req.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  // Même fermée, en production : les anciens membres sont reliés à leur fiche
  // Shopify, pour que la caisse les reconnaisse dès l'ouverture.
  if (process.env.VERCEL_ENV !== 'production') return NextResponse.json({ ok: true, actif: false })
  const supabase = getLoyaltyAdminClient()
  const anciens = await relierAnciens(supabase).catch((err) => {
    console.error('[fidelite/quotidien] anciens membres :', err)
    noterAlerte('anciens', { resultat: texteErreur(err) })
    return null
  })
  await retirerAnciennesAlertes().catch((err) => console.error('[fidelite/quotidien] anciennes alertes :', err))
  if (anciens) noterAlerte('anciens', { resultat: `${anciens.vus} vus, ${anciens.relies} reliés, ${anciens.fini ? 'fini' : 'à suivre'}` })
  if (!moteurActif()) return NextResponse.json({ ok: true, actif: false, anciens })

  try {
    await ouvrir(supabase)
    // Avant l'expiration : dans la nuit du 31/12 au 1er janvier, le relevé montre
    // la cagnotte encore entière, à la date du 31/12.
    const jour = jourDeParis(new Date())
    const garde = jour.endsWith('-01-01') || new Date(`${jour}T12:00:00Z`).getUTCDay() === 1
    if (garde) await releve(supabase, true)
    const expiration = await expirerCagnottes(supabase)
    const anonymisation = await anonymiserInactifs(supabase)
    const etiquettes = await synchroniserBons(supabase, await bonsEnRetard(supabase))
    const diamant = await synchroniserDiamant(supabase, await acheteursRecents(supabase))
    const pauses = PARTENAIRES_OUVERTS ? { pauses: await mettreEnPause(supabase), effaces: await purger(supabase) } : {}
    return NextResponse.json({ ok: true, actif: true, releve: garde, expiration, anonymisation, etiquettes, diamant, ...pauses, anciens })
  } catch (err) {
    console.error('[fidelite/quotidien]', err)
    return NextResponse.json({ error: 'db' }, { status: 500 })
  }
}
