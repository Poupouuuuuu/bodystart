import { NextRequest, NextResponse } from 'next/server'
import { COOKIE_LIEN_COMPTE, DUREE_COOKIE_LIEN_COMPTE_S, lireLienCompte } from '@/lib/lien-compte'

// Entrée des liens « choisir un mot de passe » des e-mails Shopify
// (réinitialisation et activation, lib/lien-compte) :
// /reset-password/lien?url=<lien Shopify>. Le lien est rangé dans un cookie
// httpOnly, puis redirection vers /reset-password sans le jeton dans l'adresse.
// Un lien invalide mène à la même page, qui propose d'en demander un nouveau.

export const dynamic = 'force-dynamic'

export function GET(req: NextRequest) {
  const lien = lireLienCompte(req.nextUrl.searchParams.get('url'))
  const page = req.nextUrl.clone()
  page.pathname = '/reset-password'
  page.search = ''
  const res = NextResponse.redirect(page, 303)
  res.headers.set('Cache-Control', 'no-store')
  res.headers.set('Referrer-Policy', 'no-referrer')
  if (lien) {
    res.cookies.set(COOKIE_LIEN_COMPTE, lien.url, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: DUREE_COOKIE_LIEN_COMPTE_S,
    })
  } else {
    res.cookies.delete(COOKIE_LIEN_COMPTE)
  }
  return res
}
