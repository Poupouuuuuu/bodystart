import type { Metadata, Viewport } from 'next'
import { Inter, Fraunces } from 'next/font/google'
import '@/styles/globals.css'
import { CartProvider } from '@/context/CartContext'
import { CustomerProvider } from '@/context/CustomerContext'
import ToasterLazy from '@/components/ui/ToasterLazy'
import { getSiteUrl } from '@/lib/site-url'
import GoogleAnalytics from '@/components/analytics/GoogleAnalytics'
import MetaPixel from '@/components/analytics/MetaPixel'
import ReferralCapture from '@/components/marketing/ReferralCapture'
// CookieBanner + NewsletterPopup : lazy client-only. Next 15 interdit
// dynamic(ssr:false) dans un Server Component → isolés dans ce wrapper client.
import DeferredWidgets from '@/components/ui/DeferredWidgets'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

// REDESIGN PREMIUM V2 (2026-08) — décision Adam : direction « éditorial
// chaleureux » (registre Ritual / Huel / Aesop) en remplacement de Montserrat,
// qui donnait un rendu générique « template ». Fraunces est un serif VARIABLE :
// - axe wght (variable) → toute la graisse 300-900 sans charger 6 fichiers ;
// - axe SOFT → arrondit les terminaisons (moins sec, plus chaleureux) ;
// - axe WONK → active les formes « déviantes » (le caractère artisanal) ;
// - opsz est un axe optique automatique : Next l'inclut dans la variable font.
const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
  axes: ['SOFT', 'WONK'],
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
    template: '%s | BodyStart Nutrition',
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
      "Conseil d'humain, produits propres, livrés dans le 78. On consomme ce qu'on vend.",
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
    description: 'Compléments sport et santé, conseillés à Coignières, livrés dans le 78.',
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
// Vert BodyStart (--fresh) pour la barre d'adresse mobile / PWA.
export const viewport: Viewport = {
  themeColor: '#3B7A3F',
  // Mobile first : la page occupe tout l'ecran (encoche, barre iOS) ; les
  // elements colles en bas ajoutent env(safe-area-inset-bottom).
  viewportFit: 'cover',
}

const SONDE_418 = "(function(){var L=window.__sonde=window.__sonde||[];function d(n){if(n.nodeType===3)return '#t:'+(n.textContent||'').trim().slice(0,15);if(n.nodeType===8)return '#c:'+(n.data||'').slice(0,12);var s=n.nodeName.toLowerCase();if(n.id)s+='#'+n.id;var ty=n.getAttribute&&n.getAttribute('type');if(ty)s+='['+ty+']';if(typeof n.className==='string'&&n.className)s+='.'+n.className.split(' ')[0].slice(0,20);return s}new MutationObserver(function(ms){ms.forEach(function(m){var t=m.target;if(t!==document.body&&t!==document.head&&t.id!=='main')return;var a=[].map.call(m.addedNodes,d),r=[].map.call(m.removedNodes,d);if(!a.length&&!r.length)return;L.push([Math.round(performance.now()),document.readyState,t.nodeName.toLowerCase()+(t.id?'#'+t.id:''),a.join(' '),r.length?'- '+r.join(' '):'',m.previousSibling?'apres '+d(m.previousSibling):''])})}).observe(document.documentElement,{childList:true,subtree:true});document.addEventListener('DOMContentLoaded',function(){L.push([Math.round(performance.now()),'DCL'])});window.addEventListener('error',function(e){L.push([Math.round(performance.now()),'ERR',String(e.message).slice(0,60)])})})();"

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
      className={`${inter.variable} ${fraunces.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* SONDE 418, branche de diagnostic jamais fusionnée : journal des
            insertions sous <body>, <head> et <main> avant l'hydratation. */}
        {process.env.VERCEL_ENV !== 'production' && (
          <script dangerouslySetInnerHTML={{ __html: SONDE_418 }} />
        )}
        {/* dns-prefetch suffit pour cdn.shopify.com (images produits below-the-fold) */}
        <link rel="dns-prefetch" href="https://cdn.shopify.com" />
      </head>
      <body className="min-h-screen flex flex-col">
        {/* Voile de grain (~3 %) sur toute la page — cf. .grain-overlay */}
        <div className="grain-overlay" aria-hidden="true" />
        <CustomerProvider>
          <CartProvider>
            {children}
            <ReferralCapture />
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
