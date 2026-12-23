// Partenaires, réservé à l'équipe. GET : liste ; ?annee=AAAA : export annuel
// (tableur). POST { action, id… } : une décision à la fois.
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { estApercu, refusApercu } from '@/lib/apercu'
import { requireAdmin } from '@/lib/loyalty/admin'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import { coordonneesADemander, demander, exportAnnuel, refuser, RefusPartenaire, reprendre, suspendre, valider } from '@/lib/partenaires/programme'
import { GENRES, normaliserCode, type Genre } from '@/lib/partenaires/regles'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const anneeDeParis = () => Number(new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric' }))
const repondre = (corps: object, status = 200) => NextResponse.json(corps, { status, headers: { 'Cache-Control': 'private, no-store' } })

async function garde(): Promise<NextResponse | null> {
  const acces = await requireAdmin()
  if (!acces.ok) return repondre({ error: acces.status === 401 ? 'unauthorized' : 'forbidden' }, acces.status)
  return PARTENAIRES_OUVERTS ? null : repondre({ error: 'fermee' }, 404)
}

export async function GET(req: NextRequest) {
  const non = await garde()
  if (non) return non
  const annee = req.nextUrl.searchParams.get('annee')
  try {
    if (annee) {
      if (!/^20\d\d$/.test(annee)) return repondre({ error: 'annee' }, 400)
      return new NextResponse(await exportAnnuel(getLoyaltyAdminClient(), Number(annee)), {
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="partenaires-${annee}.csv"`, 'Cache-Control': 'private, no-store' },
      })
    }
    const client = getLoyaltyAdminClient()
    const [{ data, error }, aDemander] = await Promise.all([client.rpc('partenaire_liste'), coordonneesADemander(client, anneeDeParis())])
    if (error) throw new Error(error.message)
    return repondre({ partenaires: data ?? [], aDemander })
  } catch (err) {
    console.error('[admin/partenaires]', err)
    return repondre({ error: 'indisponible' }, 500)
  }
}

const id = z.string().uuid()
const Corps = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('creer'),
    prenom: z.string().trim().min(1).max(60),
    genre: z.enum(Object.keys(GENRES) as [Genre, ...Genre[]]),
    email: z.string().trim().toLowerCase().max(160).email(),
    code: z.string().max(40),
    /** Promesse déjà faite à ce partenaire : taux qui ne descend jamais plus bas. */
    tauxMin: z.union([z.literal(5), z.literal(7), z.literal(10)]),
    /** Commission due avant le programme, versée à l'acceptation de l'accord. */
    duCents: z.number().int().min(0).max(100_000),
    duMotif: z.string().trim().max(120),
  }),
  z.object({ action: z.literal('valider'), id, code: z.string().max(40).optional() }),
  z.object({ action: z.enum(['refuser', 'pause', 'reprendre', 'arreter']), id }),
])

export async function POST(req: NextRequest) {
  if (estApercu()) return refusApercu()
  const non = await garde()
  if (non) return non
  const lu = Corps.safeParse(await req.json().catch(() => null))
  if (!lu.success) return repondre({ error: 'champs' }, 400)
  const c = lu.data
  const client = getLoyaltyAdminClient()
  try {
    if (c.action === 'creer') {
      const issue = await demander(
        client,
        { prenom: c.prenom, genre: c.genre, email: c.email, code: normaliserCode(c.code), compte: null, ville: null, telephone: null },
        { tauxMinBp: c.tauxMin * 100, correctionCents: c.duCents, correctionMotif: c.duMotif || null }
      )
      return issue === 'creee' ? repondre({ ok: true }) : repondre({ error: 'email_connu' }, 409)
    }
    if (c.action === 'valider') return repondre({ ok: true, emailParti: await valider(client, c.id, c.code ? normaliserCode(c.code) : undefined) })
    if (c.action === 'refuser') return repondre({ ok: true, emailParti: await refuser(client, c.id) })
    if (c.action === 'reprendre') await reprendre(client, c.id)
    else await suspendre(client, c.id, c.action === 'pause' ? 'pause' : 'arrete')
    return repondre({ ok: true })
  } catch (err) {
    if (err instanceof RefusPartenaire) return repondre({ error: err.raison }, 409)
    console.error('[admin/partenaires]', err)
    return repondre({ error: 'indisponible' }, 500)
  }
}
