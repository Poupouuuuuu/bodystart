import { NextResponse } from 'next/server'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { z } from 'zod'
import { moteurActif } from '@/lib/fidelite/moteur'
import { pageCodesBs, reprendreBons } from '@/lib/fidelite/reprise'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'

// ============================================================
// POST /api/fidelite/reprise, le jour de l'ouverture de la cagnotte.
//   {}                          ouvre les bons des anciens membres (cagnotte ouverte)
//   { codesBs: true, apres }    une page de codes BS- (comptage, puis date de
//                               fin une fois DATER_CODES_BS à true)
// Rappelée jusqu'à « fini », ou jusqu'à « suite » null.
// ============================================================
// Sans authentification, volontairement, comme /api/indexnow/sync : rien ne se
// choisit dans l'appel, il ne fait que ce que la cagnotte ouverte ferait la nuit
// suivante, et le refaire est sans effet. Ne répond que des comptes et des
// identifiants de remise. Hors production : rien.

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

const configure = !!process.env.UPSTASH_REDIS_REST_URL && !process.env.UPSTASH_REDIS_REST_URL.includes('xxx')
const limite = configure ? new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(60, '10 m'), prefix: 'ratelimit:fidelite:reprise' }) : null

const Corps = z.object({ codesBs: z.literal(true).optional(), apres: z.string().max(500).nullish() })

export async function POST(req: Request) {
  if (process.env.VERCEL_ENV !== 'production') return NextResponse.json({ ok: true, actif: false })
  // Une seule limite pour tous : le travail est le même, qui que ce soit qui appelle.
  if (limite && !(await limite.limit('tous')).success) return NextResponse.json({ error: 'rate_limited' }, { status: 429 })
  const corps = Corps.safeParse(await req.json().catch(() => ({})))
  if (!corps.success) return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  if (!corps.data.codesBs && !moteurActif()) return NextResponse.json({ ok: true, actif: false })
  try {
    return NextResponse.json(
      corps.data.codesBs ? await pageCodesBs(corps.data.apres ?? null) : await reprendreBons(getLoyaltyAdminClient(), Date.now() + 45_000)
    )
  } catch (err) {
    console.error('[fidelite/reprise]', err)
    return NextResponse.json({ error: 'indisponible' }, { status: 500 })
  }
}
