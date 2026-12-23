// Limites de la page /caisse, par adresse IP et par numéro (empreinte, jamais le
// numéro). Sans limite si Upstash est absent, comme les autres routes.
import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'

type Limiteur = { limit: (cle: string) => Promise<{ success: boolean }>; getRemaining: (cle: string) => Promise<{ remaining: number }> }

let l: Record<'ip' | 'essais' | 'jour' | 'mois', Limiteur> | null = null
if (process.env.UPSTASH_REDIS_REST_URL && !process.env.UPSTASH_REDIS_REST_URL.includes('xxx')) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Ratelimit } = require('@upstash/ratelimit')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Redis } = require('@upstash/redis')
  const redis = Redis.fromEnv()
  const creer = (nom: string, limiter: unknown) => new Ratelimit({ redis, limiter, prefix: `ratelimit:caisse:${nom}` }) as Limiteur
  l = {
    // Les clients de la boutique partagent souvent la même adresse (wifi, réseau mobile).
    ip: creer('ip', Ratelimit.slidingWindow(10, '10 m')),
    essais: creer('essais', Ratelimit.slidingWindow(5, '1 d')),
    jour: creer('jour', Ratelimit.fixedWindow(1, '1 d')),
    mois: creer('mois', Ratelimit.fixedWindow(3, '30 d')),
  }
}

const cle = (e164: string) => createHash('sha256').update(e164).digest('hex').slice(0, 32)

/** 10 envois par 10 minutes et par adresse IP. */
export async function ipPermise(req: NextRequest): Promise<boolean> {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? req.headers.get('x-real-ip') ?? '127.0.0.1'
  return !l || (await l.ip.limit(ip)).success
}

/** 5 essais par jour et par numéro. */
export const essaiPermis = async (e164: string): Promise<boolean> => !l || (await l.essais.limit(cle(e164))).success

/** Un achat ajouté par jour et trois par mois et par numéro : lu avant, compté seulement si l'achat est ajouté. */
export async function ajoutPermis(e164: string): Promise<boolean> {
  if (!l) return true
  const restes = await Promise.all([l.jour.getRemaining(cle(e164)), l.mois.getRemaining(cle(e164))])
  return restes.every((r) => r.remaining > 0)
}
export async function compterAjout(e164: string): Promise<void> {
  if (l) await Promise.all([l.jour.limit(cle(e164)), l.mois.limit(cle(e164))])
}
