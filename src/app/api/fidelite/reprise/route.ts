import { NextResponse } from 'next/server'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { z } from 'zod'
import { relierAnciens } from '@/lib/fidelite/fiches'
import { moteurActif } from '@/lib/fidelite/moteur'
import { pageCodesBs, reprendreBons } from '@/lib/fidelite/reprise'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'

// ============================================================
// POST /api/fidelite/reprise, le jour de l'ouverture de la cagnotte.
//   {}                          relie les anciens membres à leur fiche Shopify (même
//                               fermée), puis ouvre leurs bons (cagnotte ouverte)
//   { codesBs: true, apres }    une page de codes BS- (comptage, puis date de
//                               fin une fois DATER_CODES_BS à true)
// Rappelée jusqu'à « fini », ou jusqu'à « suite » null.
// ============================================================
// Sans authentification, volontairement, comme /api/indexnow/sync : rien ne se
// choisit dans l'appel, il ne fait que ce que le passage de la nuit suivante
// ferait, et le refaire est sans effet. Ne répond que des comptes et des
// identifiants de remise. Hors production : rien.

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

const configure = !!process.env.UPSTASH_REDIS_REST_URL && !process.env.UPSTASH_REDIS_REST_URL.includes('xxx')
const limiteur = (max: number, prefix: string) => (configure ? new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(max, '10 m'), prefix }) : null)
// Une seule limite pour tous : le travail est le même, qui que ce soit qui appelle.
// Peu d'appels pour les membres : chacun peut durer 45 s et interroge Shopify sans arrêt.
const limites = { membres: limiteur(10, 'ratelimit:fidelite:reprise:membres'), codesBs: limiteur(60, 'ratelimit:fidelite:reprise') }

const Corps = z.object({ codesBs: z.literal(true).optional(), apres: z.string().max(500).nullish() })

export async function POST(req: Request) {
  if (process.env.VERCEL_ENV !== 'production') return NextResponse.json({ ok: true, actif: false })
  const corps = Corps.safeParse(await req.json().catch(() => ({})))
  if (!corps.success) return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  const limite = corps.data.codesBs ? limites.codesBs : limites.membres
  if (limite && !(await limite.limit('tous')).success) return NextResponse.json({ error: 'rate_limited' }, { status: 429 })
  try {
    if (corps.data.codesBs) return NextResponse.json(await pageCodesBs(corps.data.apres ?? null))
    const echeance = Date.now() + 45_000
    const client = getLoyaltyAdminClient()
    const anciens = await relierAnciens(client, echeance)
    if (!anciens.fini || !moteurActif()) return NextResponse.json({ anciens, fini: anciens.fini })
    return NextResponse.json({ anciens, ...(await reprendreBons(client, echeance)) })
  } catch (err) {
    console.error('[fidelite/reprise]', err)
    return NextResponse.json({ error: 'indisponible' }, { status: 500 })
  }
}
