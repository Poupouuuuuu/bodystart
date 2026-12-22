/**
 * Limite des envois de numéro (activation de la cagnotte, changement de numéro
 * dans le compte) : par compte et par adresse IP. Sans limite si Upstash est
 * absent, comme les autres routes.
 */
import type { NextRequest } from 'next/server'

type Limiteur = { limit: (cle: string) => Promise<{ success: boolean }> }

let limiteurs: { court: Limiteur; jour: Limiteur } | null = null
if (process.env.UPSTASH_REDIS_REST_URL && !process.env.UPSTASH_REDIS_REST_URL.includes('xxx')) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Ratelimit } = require('@upstash/ratelimit')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Redis } = require('@upstash/redis')
  const redis = Redis.fromEnv()
  limiteurs = {
    court: new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(5, '10 m'), prefix: 'ratelimit:loyalty:me:enroll' }),
    jour: new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, '1 d'), prefix: 'ratelimit:loyalty:numero:jour' }),
  }
}

/** true si la demande peut passer : 5 par 10 minutes et 10 par jour, par compte et par IP. */
export async function numeroAutorise(req: NextRequest, compteShopify: string): Promise<boolean> {
  if (!limiteurs) return true
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? req.headers.get('x-real-ip') ?? '127.0.0.1'
  const cles = [ip, compteShopify]
  const { court, jour } = limiteurs
  const reponses = await Promise.all(cles.flatMap((cle) => [court.limit(cle), jour.limit(cle)]))
  return reponses.every((r) => r.success)
}
