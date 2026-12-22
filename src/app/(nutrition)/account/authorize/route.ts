// Retour de Shopify après le code. Adresse déclarée dans l'admin Shopify
// (Callback URI) : ne pas la changer sans la changer là-bas.
import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { CONNEXION_PAR_CODE } from '@/lib/connexion-code/config'
import { echangerCode, origineDe } from '@/lib/connexion-code/oauth'
import { poserSession, reprendreDepart } from '@/lib/connexion-code/session'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const origine = origineDe(req.headers)
  if (!CONNEXION_PAR_CODE || !origine) return NextResponse.redirect(new URL('/login', req.url), 303)
  const p = req.nextUrl.searchParams
  const c = await cookies()
  const depart = reprendreDepart(c)
  const code = p.get('code')
  if (!code || !depart || p.get('state') !== depart.etat) {
    console.warn('[compte/authorize] retour refusé :', p.get('error') ?? (depart ? 'état différent' : 'départ inconnu'))
    return NextResponse.redirect(`${origine}/login?erreur=connexion`, 303)
  }
  try {
    poserSession(c, await echangerCode(code, depart, origine))
    return NextResponse.redirect(`${origine}${depart.retour}`, 303)
  } catch (err) {
    console.error('[compte/authorize]', err)
    return NextResponse.redirect(`${origine}/login?erreur=connexion`, 303)
  }
}
