'use client'

import dynamic from 'next/dynamic'

/**
 * Bandeau cookies, chargé en lazy et SANS SSR : il ne s'affiche que si aucun
 * consentement n'est gardé dans le navigateur. Next 15 interdit `next/dynamic`
 * avec `ssr: false` dans un Server Component (le root layout), d'où ce fichier.
 *
 * La fenêtre « -5 % » (code BIENVENUE5) a été retirée le 24/12/2026 : l'offre de
 * bienvenue est la cagnotte, l'inscription aux e-mails est dans le pied de page.
 */
const CookieBanner = dynamic(() => import('@/components/ui/CookieBanner'), { ssr: false })

export default function DeferredWidgets() {
  return <CookieBanner />
}
