// Lien d'un partenaire : /avec/CODE ouvre l'accueil avec son code. Code mal
// écrit ou programme fermé : l'accueil, sans rien dire. Le code lui-même est
// vérifié ensuite par components/partenaires/CodeDuLien.
import { NextRequest, NextResponse } from 'next/server'
import { PARAMETRE } from '@/lib/partenaires/lien'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import { normaliserCode, refusCode } from '@/lib/partenaires/regles'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = normaliserCode((await params).code)
  const accueil = new URL('/', req.nextUrl)
  if (PARTENAIRES_OUVERTS && !refusCode(code)) {
    accueil.search = new URLSearchParams({ [PARAMETRE]: code, utm_source: 'partenaire', utm_medium: 'lien', utm_campaign: code }).toString()
  }
  return NextResponse.redirect(accueil, { status: 307, headers: { 'X-Robots-Tag': 'noindex, nofollow' } })
}
