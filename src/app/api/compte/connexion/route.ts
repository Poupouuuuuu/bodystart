// POST (formulaire de /login et /register) : départ vers la page de code de
// Shopify. Un formulaire simple : marche sans JavaScript.
import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { CONNEXION_PAR_CODE } from '@/lib/connexion-code/config'
import { memeOrigine, origineDe, preparerDepart } from '@/lib/connexion-code/oauth'
import { garderDepart } from '@/lib/connexion-code/session'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(req: NextRequest) {
  if (!CONNEXION_PAR_CODE) return NextResponse.json({ error: 'inactive' }, { status: 404 })
  const origine = origineDe(req.headers)
  if (!origine || !memeOrigine(req.headers)) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  const f = await req.formData().catch(() => null)
  const email = String(f?.get('email') ?? '').trim()
  if (email.length > 254 || !EMAIL.test(email)) return NextResponse.redirect(`${origine}/login?erreur=email`, 303)
  const { url, depart } = preparerDepart(origine, { retour: f?.get('retour')?.toString(), email, offres: f?.get('offres') === '1' })
  garderDepart(await cookies(), depart)
  return NextResponse.redirect(url, 303)
}
