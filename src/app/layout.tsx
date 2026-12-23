import type { Metadata, Viewport } from 'next'
import { Archivo } from 'next/font/google'
import '@/styles/globals.css'
import { CartProvider } from '@/context/CartContext'
import { CustomerProvider } from '@/context/CustomerContext'
import ToasterLazy from '@/components/ui/ToasterLazy'
import { getSiteUrl } from '@/lib/site-url'
import GoogleAnalytics from '@/components/analytics/GoogleAnalytics'
import MetaPixel from '@/components/analytics/MetaPixel'
import ReferralCapture from '@/components/marketing/ReferralCapture'
import CodeDuLien from '@/components/partenaires/CodeDuLien'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
// CookieBanner + NewsletterPopup : lazy client-only. Next 15 interdit
// dynamic(ssr:false) dans un Server Component → isolés dans ce wrapper client.
import DeferredWidgets from '@/components/ui/DeferredWidgets'

// Refonte 2027 (maquette validée le 22/12/2026) : une seule police pour tout le
// site, Archivo variable (90 Ko, contre 110 Ko pour Inter + Fraunces). L'axe
// `wdth` donne les titres condensés et le mot BODYSTART élargi : voir
// `font-stretch` dans styles/globals.css.
const archivo = Archivo({
  subsets: ['latin'],
  variable: '--font-archivo',
  display: 'swap',
  axes: ['wdth'],
})

// metadataBase doit etre une URL valide. getSiteUrl() lit NEXT_PUBLIC_SITE_URL
// (configure sur Vercel) ; fallback = domaine reel actuel pour que new URL() ne
// throw pas en dev local sans config. Aucun domaine non confirme n'est inscrit
// dans le code : le seul fallback est l'URL Vercel actuellement deployee.
const SITE_URL = getSiteUrl() || 'https://bodystart.vercel.app'

// Vérification du domaine pour Meta (Business Manager, sécurité de la marque).
// Valeur publique (elle se lit dans le HTML), rendue seulement si la variable existe.
const FB_DOMAIN_VERIFICATION = process.env.NEXT_PUBLIC_FB_DOMAIN_VERIFICATION?.trim()

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    template: '%s | BodyStart',
    default: 'BodyStart, compléments sport et santé à Coignières (78)',
  },
  description:
    "BodyStart, ta boutique de compléments sport et santé à Coignières. Conseil d'humain en magasin, produits propres et bien dosés, livraison dans le 78, retrait immédiat en boutique si en stock.",
  keywords: [
    'compléments alimentaires Coignières',
    'whey',
    'créatine',
    'magnésium',
    'oméga 3',
    'collagène',
    'nutrition sportive Yvelines',
    'click and collect 78',
    'BodyStart',
  ],
  authors: [{ name: 'BodyStart' }],
  creator: 'BodyStart',
  // Pas de alternates.canonical ni openGraph.url ici : ces 2 champs sont
  // par-page (cf. src/lib/seo.ts). Sans definition globale, Next.js
  // n'emet pas de balise canonical heritee qui polluerait toutes les pages
  // sans override.
  openGraph: {
    siteName: 'BodyStart Nutrition',
    locale: 'fr_FR',
    type: 'website',
    title: 'BodyStart, compléments sport et santé à Coignières',
    description:
      "Conseil d'humain, produits propres, livrés partout en France. On consomme ce qu'on vend.",
    images: [
      {
        url: '/assets/logos/logo-v2-og.png',
        width: 1200,
        height: 630,
        alt: 'BodyStart',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'BodyStart, compléments sport et santé',
    description: 'Compléments sport et santé, conseillés à Coignières, livrés partout en France.',
    images: ['/assets/logos/logo-v2-og.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  // <meta name="facebook-domain-verification" content="…"> sur toutes les pages.
  ...(FB_DOMAIN_VERIFICATION
    ? { verification: { other: { 'facebook-domain-verification': FB_DOMAIN_VERIFICATION } } }
    : {}),
}

// Next 14 : themeColor vit dans l'export viewport (plus dans metadata).
// Noir du bandeau d'annonce (--color-ink) pour la barre d'adresse mobile / PWA.
export const viewport: Viewport = {
  themeColor: '#171614',
  // Mobile first : la page occupe tout l'ecran (encoche, barre iOS) ; les
  // elements colles en bas ajoutent env(safe-area-inset-bottom).
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    // suppressHydrationWarning : certaines extensions de navigateur (mode
    // sombre, traduction) ajoutent des attributs à <html> avant l'hydratation ;
    // la suppression est limitée à CET élément, les écarts des enfants
    // remontent toujours.
    <html
      lang="fr"
      className={archivo.variable}
      suppressHydrationWarning
    >
      <head>
        {/* dns-prefetch suffit pour cdn.shopify.com (images produits below-the-fold) */}
        <link rel="dns-prefetch" href="https://cdn.shopify.com" />
      </head>
      <body className="min-h-screen flex flex-col">
        <CustomerProvider>
          <CartProvider>
            {children}
            <ReferralCapture />
            {PARTENAIRES_OUVERTS && <CodeDuLien />}
            <GoogleAnalytics />
            <MetaPixel />
            <DeferredWidgets />
            <ToasterLazy />
          </CartProvider>
        </CustomerProvider>
      </body>
    </html>
  )
}
