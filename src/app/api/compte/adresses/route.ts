// Carnet d'adresses du client connecté : POST { adresse }, PATCH { id,
// adresse?, defaut? }, DELETE { id }. Réponse : { messages } (vide = fait).
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  compteFetch,
  CREER_ADRESSE,
  messageErreurCompte,
  MODIFIER_ADRESSE,
  SUPPRIMER_ADRESSE,
  versAdresseShopify,
} from '@/lib/connexion-code/compte-shopify'
import { memeOrigine } from '@/lib/connexion-code/oauth'
import { avecJeton } from '@/lib/connexion-code/session'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const texte = z.string().trim().max(255)
const Adresse = z.object({
  address1: texte.min(1),
  address2: texte.optional(),
  city: texte.min(1),
  zip: texte.min(1),
  country: texte.default('France'),
  phone: texte.optional(),
  firstName: texte.optional(),
  lastName: texte.optional(),
  company: texte.optional(),
})
const id = z.string().regex(/^gid:\/\/shopify\/CustomerAddress\/[\w?=&%.-]+$/)
const Creation = z.object({ adresse: Adresse })
const Modification = z.object({ id, adresse: Adresse.optional(), defaut: z.literal(true).optional() })
const Suppression = z.object({ id })

type Resultat = Record<string, { userErrors: { code: string | null }[] }>

async function executer(req: NextRequest, preparer: (corps: unknown) => [string, Record<string, unknown>] | null) {
  if (!memeOrigine(req.headers)) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  const demande = preparer(await req.json().catch(() => null))
  if (!demande) return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  try {
    const r = await avecJeton((jeton) => compteFetch<Resultat>(jeton, ...demande))
    if (!r) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    return NextResponse.json({ messages: Object.values(r).flatMap((m) => m.userErrors.map(messageErreurCompte)) })
  } catch (err) {
    console.error('[compte/adresses]', err)
    return NextResponse.json({ error: 'indisponible' }, { status: 503 })
  }
}

export const POST = (req: NextRequest) =>
  executer(req, (corps) => {
    const c = Creation.safeParse(corps)
    return c.success ? [CREER_ADRESSE, { address: { countryCode: 'FR', ...versAdresseShopify(c.data.adresse) } }] : null
  })

export const PATCH = (req: NextRequest) =>
  executer(req, (corps) => {
    const c = Modification.safeParse(corps)
    if (!c.success || (!c.data.adresse && !c.data.defaut)) return null
    return [MODIFIER_ADRESSE, { id: c.data.id, address: c.data.adresse ? versAdresseShopify(c.data.adresse) : undefined, defaut: c.data.defaut }]
  })

export const DELETE = (req: NextRequest) =>
  executer(req, (corps) => {
    const c = Suppression.safeParse(corps)
    return c.success ? [SUPPRIMER_ADRESSE, { id: c.data.id }] : null
  })
