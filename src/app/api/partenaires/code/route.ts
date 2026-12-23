// GET ?code= : ce code de partenaire marche-t-il en ce moment ? Pour ne jamais
// annoncer −5 % avec un code arrêté, en pause ou inventé. Ne reçoit que le mot
// du code. 30 demandes par minute et par IP.
import { NextRequest, NextResponse } from 'next/server'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import { normaliserCode, refusCode } from '@/lib/partenaires/regles'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

let limiteur: { limit: (cle: string) => Promise<{ success: boolean }> } | null = null
if (process.env.UPSTASH_REDIS_REST_URL && !process.env.UPSTASH_REDIS_REST_URL.includes('xxx')) {
  const { Ratelimit } = require('@upstash/ratelimit')
  const { Redis } = require('@upstash/redis')
  limiteur = new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(30, '1 m'), prefix: 'ratelimit:partenaires:code' })
}

/** Un « oui » sert 5 minutes à tout le monde ; un « non » n'est jamais gardé (code activé à l'instant). */
const repondre = (actif: boolean, status = 200) =>
  NextResponse.json({ actif }, { status, headers: { 'Cache-Control': actif ? 'public, max-age=0, s-maxage=300' : 'no-store' } })

export async function GET(req: NextRequest) {
  if (!PARTENAIRES_OUVERTS) return repondre(false, 404)
  const code = normaliserCode(req.nextUrl.searchParams.get('code') ?? '')
  if (refusCode(code)) return repondre(false)
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1'
  if (limiteur && !(await limiteur.limit(ip)).success) return repondre(false, 429)
  const { data, error } = await getLoyaltyAdminClient().from('partenaires').select('id').eq('code', code).eq('statut', 'actif').maybeSingle()
  if (error) console.error('[partenaires/code]', error.message)
  return repondre(!!data, error ? 500 : 200)
}
