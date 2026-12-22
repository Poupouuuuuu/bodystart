// POST : formulaire « Demande ton code » de /partenaires. 5 demandes par 10 minutes et par IP.
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { estApercu, refusApercu } from '@/lib/apercu'
import { normalizeToE164 } from '@/lib/loyalty/phone'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import { demander, RefusPartenaire } from '@/lib/partenaires/programme'
import { GENRES, normaliserCode, refusCode, type Genre } from '@/lib/partenaires/regles'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

let limiteur: { limit: (cle: string) => Promise<{ success: boolean }> } | null = null
if (process.env.UPSTASH_REDIS_REST_URL && !process.env.UPSTASH_REDIS_REST_URL.includes('xxx')) {
  const { Ratelimit } = require('@upstash/ratelimit')
  const { Redis } = require('@upstash/redis')
  limiteur = new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(5, '10 m'), prefix: 'ratelimit:partenaires:demande' })
}

const ligne = (max: number) => z.string().trim().max(max).transform((t) => t.replace(/\s+/g, ' '))
const Corps = z.object({
  prenom: ligne(60).pipe(z.string().min(1)),
  genre: z.enum(Object.keys(GENRES) as [Genre, ...Genre[]]),
  compte: ligne(120).default(''),
  ville: ligne(80).default(''),
  email: z.string().trim().toLowerCase().max(160).email(),
  telephone: z.string().max(32),
  code: z.string().max(40),
  majeur: z.literal(true),
  regles: z.literal(true),
})

export async function POST(req: NextRequest) {
  if (!PARTENAIRES_OUVERTS) return NextResponse.json({ error: 'fermee' }, { status: 404 })
  if (estApercu()) return refusApercu()
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1'
  if (limiteur && !(await limiteur.limit(ip)).success) {
    return NextResponse.json({ error: "Trop de demandes d'un coup. Réessaie dans quelques minutes." }, { status: 429 })
  }
  const lu = Corps.safeParse(await req.json().catch(() => null))
  if (!lu.success) return NextResponse.json({ error: 'Il manque une information. Relis le formulaire.' }, { status: 400 })
  const d = lu.data
  const telephone = normalizeToE164(d.telephone)
  if (!telephone) return NextResponse.json({ error: "Ce numéro de téléphone n'est pas valide." }, { status: 400 })
  const code = normaliserCode(d.code)
  const refus = refusCode(code)
  if (refus) return NextResponse.json({ error: `Choisis un autre code. ${refus}` }, { status: 400 })
  try {
    await demander(getLoyaltyAdminClient(), { prenom: d.prenom, genre: d.genre, compte: d.compte || null, ville: d.ville || null, email: d.email, telephone, code })
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof RefusPartenaire) return NextResponse.json({ error: 'Ce code est déjà pris. Choisis-en un autre.' }, { status: 409 })
    console.error('[partenaires/demande]', err)
    return NextResponse.json({ error: "Ta demande n'est pas partie. Réessaie, ou appelle-nous au 07 61 84 75 80." }, { status: 500 })
  }
}
