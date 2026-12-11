import Link from 'next/link'
import Image from '@/components/ui/Image'
import CookieSettingsButton from '@/components/ui/CookieSettingsButton'
import { decorSaison } from '@/components/saison/decors'
import type { ThemeSaison } from '@/lib/saison'
import { getMoyensPaiement } from '@/lib/shopify/paiement'
import { horairesFetesActifs } from '@/lib/fermetures'
import {
  MapPin,
  Phone,
  Clock,
  ShieldCheck,
  Truck,
  Store,
  Headphones,
} from 'lucide-react'

// lucide-react 1.x a retiré les icônes de marque (Instagram, etc.) pour raisons
// de trademark → SVG inline (glyphe Instagram générique, currentColor).
function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  )
}
import { FREE_SHIPPING_LABEL, MONDIAL_RELAY, PICKUP_PROMISE, formatShippingPrice } from '@/lib/shipping'

// Footer — copy spec §3.9 et §3.10
//
// Note : "Sante & bien-etre" est remonte en 3e position (pas en dernier)
// pour incarner le positionnement 50/50 sport/sante. cf. spec §3.10.
//
// Reseaux sociaux : on ne garde QUE Instagram (lien reel quand disponible).
// Facebook + TikTok masques tant que les comptes ne sont pas prets (spec §3.10).
//
// Forfaits livraison sous 85 € (decision Adam 2026-05-23) :
//   - Mondial Relay : 4,90 €
//   - Colissimo (domicile) : 6,90 €
// Au-dessus de 85 € : offerte (les deux methodes).
const FOOTER_LINKS = {
  boutique: [
    { label: 'Tous les produits', href: '/products' },
    { label: 'Packs & Économies', href: '/packs' },
    // Pages catégories SEO (liens entrants sitewide — cf. src/lib/categories.ts)
    { label: 'Protéines', href: '/categories/proteines' },
    { label: 'Créatine', href: '/categories/creatine' },
    { label: 'Barres protéinées', href: '/categories/barres-proteinees' },
    { label: 'Pré-workout', href: '/categories/pre-workout' },
    { label: 'Acides aminés', href: '/categories/acides-amines' },
    { label: 'Santé & bien-être', href: '/categories/sante' },
    { label: 'Brûleurs', href: '/categories/bruleurs' },
  ],
  compte: [
    { label: 'Mon Compte', href: '/account' },
    { label: 'Mes Commandes', href: '/account?tab=orders' },
    { label: 'Guides nutrition', href: '/blog' },
    { label: 'Pourquoi BodyStart ?', href: '/pourquoi-bodystart' },
    { label: 'Livraison & Retours', href: '/livraison' },
    { label: 'FAQ', href: '/faq' },
  ],
  legal: [
    { label: 'Mentions légales', href: '/mentions-legales' },
    { label: 'CGV', href: '/cgv' },
    { label: 'Confidentialité', href: '/confidentialite' },
    { label: 'Cookies', href: '/cookies' },
  ],
}

// 4 nouvelles puces (copy spec §3.9)
const TRUST_BADGES = [
  {
    icon: ShieldCheck,
    label: 'Paiement sécurisé',
    // Remplacé au rendu par les moyens lus dans Shopify (lib/shopify/paiement).
    sub: '',
  },
  {
    icon: Truck,
    label: `Livraison offerte ${FREE_SHIPPING_LABEL}`,
    sub: `Sinon dès ${formatShippingPrice(MONDIAL_RELAY.priceCents)} (relais)`,
  },
  {
    icon: Store,
    label: 'Click & Collect gratuit',
    sub: PICKUP_PROMISE.court,
  },
  {
    icon: Headphones,
    label: 'On répond 6j/7',
    sub: 'Au téléphone et en boutique',
  },
]

const INSTAGRAM_URL = 'https://www.instagram.com/bodystart_nutrition/'

/** theme : période du mode saison au rendu (frise décorative en tête, lib/saison). */
export default async function Footer({ theme = null }: { theme?: ThemeSaison | null }) {
  const fetes = horairesFetesActifs(new Date())
  const Frise = decorSaison(theme)?.Frise
  const paiement = await getMoyensPaiement()
  const badges = TRUST_BADGES.map((b) => (b.icon === ShieldCheck ? { ...b, sub: paiement.court } : b))
  return (
    <footer className="bg-white border-t border-spruce/10">
      {Frise && <Frise />}

      {/* ─── Trust Badges ─── */}
      <div className="border-b border-spruce/10">
        <div className="container mx-auto px-4 lg:px-8 py-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {badges.map(({ icon: Icon, label, sub }) => (
              <div key={label} className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-sage flex items-center justify-center flex-shrink-0">
                  <Icon className="w-5 h-5 text-spruce" />
                </div>
                <div>
                  <p className="text-ink text-sm font-semibold">{label}</p>
                  <p className="text-ink-mute text-xs">{sub}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── Contenu Principal ─── */}
      <div className="pt-14 pb-10">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-12 mb-12">

            {/* Colonne 1 : Logo & Marque */}
            <div className="col-span-2 md:col-span-1">
              {/* Cible de 44 px ; -mt-1 / mb-4 gardent la même place au logo (36 px). */}
              <Link href="/" className="inline-flex min-h-[44px] items-center -mt-1 mb-4">
                <Image
                  src="/assets/logos/logo-v2-horizontal.png"
                  alt="BodyStart Nutrition"
                  width={155}
                  height={50}
                  className="h-9 w-auto"
                />
              </Link>
              <p className="text-ink-mute text-sm leading-relaxed mb-6 max-w-xs">
                Compléments sport et santé, conseillés à Coignières, livrés dans le 78.
              </p>
              {/* Reseaux sociaux : Instagram visible, Facebook+TikTok masques tant
                  qu'on n'a pas de comptes prets (spec §3.10). */}
              <div className="flex gap-2.5">
                <a
                  href={INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram BodyStart"
                  className="w-11 h-11 rounded-full bg-sage flex items-center justify-center text-ink hover:bg-fresh hover:text-white transition-colors"
                >
                  <InstagramIcon className="w-5 h-5" />
                </a>
              </div>
            </div>

            {/* Colonne 2 : Boutique */}
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute mb-5">
                Boutique
              </h4>
              <ul className="space-y-1">
                {FOOTER_LINKS.boutique.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="flex min-h-[44px] items-center text-sm text-ink-mute hover:text-spruce transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Colonne 3 : Aide */}
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute mb-5">
                Aide
              </h4>
              <ul className="space-y-1">
                {FOOTER_LINKS.compte.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="flex min-h-[44px] items-center text-sm text-ink-mute hover:text-spruce transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Colonne 4 : Boutique physique */}
            <div className="col-span-2 lg:col-span-1">
              <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute mb-5">
                Notre boutique
              </h4>
              <ul className="space-y-4">
                <li className="flex items-start gap-3 text-sm text-ink-mute">
                  <MapPin className="w-4 h-4 text-spruce mt-0.5 flex-shrink-0" />
                  <span>8 Rue du Pont des Landes<br />78310 Coignières</span>
                </li>
                <li className="flex items-center gap-3 text-sm text-ink-mute">
                  <Phone className="w-4 h-4 text-spruce flex-shrink-0" />
                  <a href="tel:+33761847580" className="inline-flex min-h-[44px] items-center hover:text-spruce transition-colors">
                    07 61 84 75 80
                  </a>
                </li>
                {/* Liens SEO : cibles de 44 px ; -my-2 garde l'espacement de la liste
                    (zones jointives sans chevauchement avec space-y-4). */}
                <li className="text-sm">
                  <Link href="/complements-alimentaires-coignieres" className="inline-flex min-h-[44px] -my-2 items-center text-ink-mute hover:text-spruce transition-colors">
                    Compléments alimentaires à Coignières
                  </Link>
                </li>
                <li className="text-sm">
                  <Link href="/complements-alimentaires-yvelines" className="inline-flex min-h-[44px] -my-2 items-center text-ink-mute hover:text-spruce transition-colors">
                    Compléments alimentaires dans les Yvelines
                  </Link>
                </li>
                <li className="flex items-start gap-3 text-sm text-ink-mute">
                  <Clock className="w-4 h-4 text-spruce mt-0.5 flex-shrink-0" />
                  <span>Du lundi au samedi, 11&nbsp;h à 19&nbsp;h, jours fériés compris</span>
                </li>
                {/* Horaires des fêtes (lib/fermetures) : exception aux jours fériés, retirée seule le 02/01 au soir. */}
                {fetes && (
                  <li className="text-sm">
                    <Link
                      href="/stores#horaires-fetes"
                      className="inline-flex min-h-[44px] -my-2 items-center pl-7 font-semibold text-spruce underline underline-offset-2 hover:text-fresh-deep transition-colors"
                    >
                      Fêtes&nbsp;: fermé les 25/12 et 01/01, horaires ici
                    </Link>
                  </li>
                )}
              </ul>
            </div>

          </div>

          {/* ─── Bottom Bar ─── */}
          <div className="border-t border-spruce/10 pt-6 flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-xs text-ink-mute">
              © {new Date().getFullYear()} BodyStart Nutrition. Tous droits réservés.
            </p>
            <div className="flex flex-wrap justify-center gap-4 md:gap-6">
              {FOOTER_LINKS.legal.map((link) => (
                <Link
                  key={link.label}
                  href={link.href}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-xs text-ink-mute hover:text-spruce transition-colors"
                >
                  {link.label}
                </Link>
              ))}
              <CookieSettingsButton className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-xs text-ink-mute hover:text-spruce transition-colors" />
            </div>
          </div>

        </div>
      </div>
    </footer>
  )
}
