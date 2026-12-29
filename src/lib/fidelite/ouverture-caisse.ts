// Qui a OUVERT une cagnotte sur /caisse : la vente de ce jour-là et, s'il l'a
// donné, son e-mail. C'est la seule preuve acceptée plus tard pour retrouver
// cette cagnotte en ligne (retrouver.ts).
//
// Pourquoi seulement l'ouverture : sur /caisse, ni le mobile ni l'e-mail ne sont
// vérifiés. Un achat ajouté à une cagnotte qui existait déjà ne prouve rien :
// il suffirait de payer une barre, de taper le mobile d'un autre, puis de
// reprendre sa cagnotte en ligne.
//
// Upstash, un an. L'e-mail n'est jamais gardé en clair : une empreinte, propre à
// chaque cagnotte. Sans Upstash, rien n'est noté : la boutique relie au comptoir.
import { createHash } from 'node:crypto'
import { Redis } from '@upstash/redis'

const configure = !!process.env.UPSTASH_REDIS_REST_URL && !process.env.UPSTASH_REDIS_REST_URL.includes('xxx')
const redis = configure ? Redis.fromEnv() : null
const UN_AN_S = 365 * 24 * 3600

type Ouverture = { vente: string; email: string | null }
const cle = (membre: string) => `caisse:ouverture:${membre}`
const empreinte = (membre: string, email: string) => createHash('sha256').update(`${membre}|${email.trim().toLowerCase()}`).digest('hex')

export async function noterOuverture(membre: string, o: { vente: string; email?: string | null }): Promise<void> {
  await redis?.set(cle(membre), { vente: o.vente, email: o.email ? empreinte(membre, o.email) : null } satisfies Ouverture, { ex: UN_AN_S })
}

/** Cette preuve est-elle celle de l'ouverture ? En cas de panne : non. */
export async function preuveOuverture(membre: string, preuve: { email: string } | { vente: string }): Promise<boolean> {
  try {
    const o = await redis?.get<Ouverture>(cle(membre))
    if (!o) return false
    return 'vente' in preuve ? o.vente === preuve.vente : !!o.email && o.email === empreinte(membre, preuve.email)
  } catch (err) {
    console.error('[ouverture-caisse]', err)
    return false
  }
}

/** Cagnotte retrouvée : la preuve ne sert qu'une fois. */
export async function oublierOuverture(membre: string): Promise<void> {
  await redis?.del(cle(membre)).catch((err: unknown) => console.error('[ouverture-caisse]', err))
}
