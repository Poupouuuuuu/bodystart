// Espace du partenaire connecté. GET : son accord à accepter, ou ses ventes.
// POST : acceptation de l'accord. L'identité vient de la session, jamais du corps.
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { estApercu, refusApercu } from '@/lib/apercu'
import { resolveLoyaltyForSession } from '@/lib/loyalty/session'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'
import { VERSION_ACCORD } from '@/lib/partenaires/accord'
import { accordEnPanne, envoyer } from '@/lib/partenaires/emails'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import { accepter, lireEspace, RefusPartenaire } from '@/lib/partenaires/programme'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const repondre = (corps: object, status = 200) => NextResponse.json(corps, { status, headers: { 'Cache-Control': 'private, no-store' } })

async function compte() {
  const s = await resolveLoyaltyForSession()
  return s.state === 'logged_out' ? null : { email: s.shopify.email, customerId: s.state === 'enrolled' ? s.customer.id : null }
}

export async function GET() {
  if (!PARTENAIRES_OUVERTS) return repondre({ error: 'fermee' }, 404)
  const c = await compte()
  if (!c) return repondre({ error: 'unauthorized' }, 401)
  try {
    return repondre({ ...(await lireEspace(getLoyaltyAdminClient(), c.email, c.customerId)), cagnotte: c.customerId !== null })
  } catch (err) {
    console.error('[partenaires/moi]', err)
    return repondre({ error: 'indisponible' }, 500)
  }
}

const ligne = (min: number, max: number) => z.string().max(max).transform((t) => t.trim().replace(/\s+/g, ' ')).pipe(z.string().min(min))
const Corps = z.object({
  nom: ligne(3, 120),
  adresse: ligne(0, 240).default(''),
  pays: ligne(0, 60).default(''),
  siret: z.string().max(30).default('').transform((t) => t.replace(/\s/g, '')).pipe(z.string().regex(/^(\d{14})?$/)),
  accepte: z.literal(true),
  /** Version affichée à l'écran : une page restée ouverte ne signe pas un autre texte. */
  version: z.literal(VERSION_ACCORD),
})

export async function POST(req: NextRequest) {
  if (!PARTENAIRES_OUVERTS) return repondre({ error: 'fermee' }, 404)
  if (estApercu()) return refusApercu()
  const c = await compte()
  if (!c) return repondre({ error: 'unauthorized' }, 401)
  const lu = Corps.safeParse(await req.json().catch(() => null))
  if (!lu.success) return repondre({ error: 'champs' }, 400)
  const { nom, adresse, pays, siret } = lu.data
  try {
    await accepter(getLoyaltyAdminClient(), c, { nom, adresse: adresse || null, pays: pays || 'France', siret: siret || null })
    return repondre({ ok: true })
  } catch (err) {
    // Refus normaux (déjà actif, pas de cagnotte) : son écran suffit. Le reste, l'équipe doit le savoir.
    const refus = err instanceof RefusPartenaire ? err.raison : null
    if (!refus || refus === 'code_pris') await envoyer(accordEnPanne({ email: c.email, raison: refus ? 'ce code existe déjà dans Shopify' : err instanceof Error ? err.message : 'inconnue' }))
    if (refus) return repondre({ error: refus }, 409)
    console.error('[partenaires/moi] accord :', err)
    return repondre({ error: 'indisponible' }, 500)
  }
}
