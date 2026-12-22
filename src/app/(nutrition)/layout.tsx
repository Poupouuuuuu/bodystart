import ZonePrincipale from '@/components/layout/ZonePrincipale'
import { Suspense } from 'react'

// 15 min (19/10/2026, mode saison) : le texte du bandeau suit le metafield
// bodystart.saison dans ce délai, même sans JS. Avant : 3600.
export const revalidate = 900
import Header from '@/components/layout/Header'
import Footer from '@/components/layout/Footer'
import CartDrawerLazy from '@/components/cart/CartDrawerLazy'
import BackToTop from '@/components/ui/BackToTop'
import BirthdayBanner from '@/components/marketing/BirthdayBanner'
import VenometteBanner from '@/components/marketing/VenometteBanner'
import NavigationTracker from '@/components/layout/NavigationTracker'
import { getCollections } from '@/lib/shopify'
import { apercuSaison, getSaison } from '@/lib/shopify/saison'
import { carteCadeauPubliee } from '@/lib/shopify/carte-publiee'
import { indexPeriode, periodeServeur } from '@/lib/saison'
import { decorSaison } from '@/components/saison/decors'
import AnimationsSaison from '@/components/saison/AnimationsSaison'
import type { ShopifyCollection } from '@/lib/shopify/types'
import { organizationJsonLd, storeJsonLd } from '@/lib/jsonld/local'

// Fallback : domaine reel actuel (Vercel), pas un domaine devine. Cf. root layout.
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bodystart.vercel.app').replace(/\/$/, '')

// Sitelinks searchbox + identite du site pour Google et les moteurs generatifs.
const webSiteJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${SITE_URL}/#website`,
  url: SITE_URL,
  name: 'BodyStart Nutrition',
  inLanguage: 'fr-FR',
  publisher: { '@id': `${SITE_URL}/#organization` },
  potentialAction: {
    '@type': 'SearchAction',
    target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/search?q={search_term_string}` },
    'query-input': 'required name=search_term_string',
  },
}

// Organization + Store (même @id partout) : src/lib/jsonld/local.ts
const organizationLd = organizationJsonLd(SITE_URL)

export default async function NutritionLayout({ children }: { children: React.ReactNode }) {
  let collections: ShopifyCollection[] = []
  try {
    collections = await getCollections(50)
  } catch {
    // Shopify non configuré — navigation vide
  }
  // Mode saison : toutes les périodes partent au header, qui recalcule la
  // période active à l'heure pile côté navigateur (le HTML est en cache).
  const [saison, carteCadeau] = await Promise.all([getSaison(), carteCadeauPubliee()])
  // Hors production, `?saison=black-week` (cookie) force un thème : null en production.
  const apercu = await apercuSaison()
  const periodeRendue = periodeServeur(saison, new Date(), apercu)
  const themeServeur = periodeRendue?.theme ?? null
  // Calculé au rendu (ISR 15 min) : les fermetures exceptionnelles passées sortent du JSON-LD.
  const storeLd = storeJsonLd(SITE_URL, new Date())
  // Déco de saison complète (haut de l'accueil, séparateurs, frise du pied de
  // page) : son CSS n'est émis que pendant la période (components/saison).
  const decor = decorSaison(themeServeur)

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webSiteJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(storeLd) }}
      />
      {/* A11y : skip-link — 1er élément focusable, visible uniquement au focus
          clavier. Évite de retraverser bandeau + nav (~10 tab stops) par page. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:bg-fresh focus:text-white focus:px-5 focus:py-3 focus:rounded-full focus:text-[14px] focus:font-semibold"
      >
        Aller au contenu
      </a>
      {/* Bandeau anniversaire (auto-expiré le 10/07/2026, heure de Paris) —
          au-dessus du header, sur toutes les pages boutique. */}
      <BirthdayBanner />
      {/* Bandeau opération Venomette (teaser le 07/09/2026, puis 08 → 20/09, heure de Paris) */}
      <VenometteBanner />
      {/* Compteur de navigations internes (bouton Retour des fiches produit) */}
      <NavigationTracker />
      {/* Déco de saison : CSS du thème et pause des animations hors écran,
          seulement pendant une période décorée (components/saison). */}
      {decor && (
        <>
          <style>{decor.css}</style>
          <AnimationsSaison />
        </>
      )}
      {/* Header et Footer HORS <Suspense> (08/10/2026) : une frontière Suspense
          autour d'un composant client fait partir son HTML dans un bloc caché,
          révélé par un script. Sans JS (ou si le script échoue), plus de menu
          ni de pied de page. Aucun des deux n'utilise useSearchParams. */}
      <Header
        collections={collections}
        saison={saison}
        rangServeur={indexPeriode(saison, periodeRendue)}
        apercu={apercu}
        previsualisation={process.env.VERCEL_ENV !== 'production'}
        carteCadeau={carteCadeau}
      />
      <Suspense fallback={null}>
        <CartDrawerLazy />
      </Suspense>
      <ZonePrincipale className="flex-1">{children}</ZonePrincipale>
      <Footer theme={themeServeur} carteCadeau={carteCadeau} />
      <BackToTop />
    </>
  )
}
