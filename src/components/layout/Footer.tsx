import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { PAGES_MARQUES } from '@/content/marques'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import Link from 'next/link'
import Image from '@/components/ui/Image'
import CookieSettingsButton from '@/components/ui/CookieSettingsButton'
import { getMoyensPaiement } from '@/lib/shopify/paiement'
import { resumeFetesActif } from '@/lib/fermetures'
import { ACCESSOIRES, LIEN_CARTE_CADEAU, RAYONS_MENU } from '@/lib/menu'
import InscriptionEmails from './InscriptionEmails'
import {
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
// Rayons : même liste et même ordre que le menu (lib/menu).
//
// Reseaux sociaux : on ne garde QUE Instagram (lien reel quand disponible).
// Facebook + TikTok masques tant que les comptes ne sont pas prets (spec §3.10).
//
// Forfaits livraison sous 85 € (decision Adam 2026-05-23) :
//   - Mondial Relay : 4,90 €
//   - Colissimo (domicile) : 6,90 €
// Au-dessus de 85 € : offerte (les deux methodes).
const FOOTER_LINKS = {
  compte: [
    { label: 'Mon Compte', href: '/account' },
    { label: 'Mes Commandes', href: '/account?tab=orders' },
    ...(CAGNOTTE_OUVERTE ? [{ label: 'Ta cagnotte', href: '/cagnotte' }] : []),
    { label: 'Parrainage', href: '/parrainage' },
    ...(PARTENAIRES_OUVERTS ? [{ label: 'Coachs, clubs, salles et créateurs', href: '/partenaires' }] : []),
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

const TITRE_COLONNE = 'mb-1 text-[16px] font-bold'
/** 44 px au doigt, plus serré à la souris. */
const LIEN = 'flex min-h-[44px] items-center text-ink-mute hover:text-ink lg:min-h-[34px]'

const INSTAGRAM_URL = 'https://www.instagram.com/bodystart_nutrition/'

export default async function Footer({
  carteCadeau = false,
}: {
  /** La carte cadeau est publiée : son lien peut s'afficher. */
  carteCadeau?: boolean
}) {
  const boutique = [...RAYONS_MENU, ACCESSOIRES, ...(carteCadeau ? [LIEN_CARTE_CADEAU] : [])]
  const fetes = resumeFetesActif(new Date())
  const paiement = await getMoyensPaiement()
  const badges = TRUST_BADGES.map((b) => (b.icon === ShieldCheck ? { ...b, sub: paiement.court } : b))
  return (
    <footer className="border-t border-ligne bg-white text-[15px]">
      <div className="pleine-largeur">
        <ul className="grid grid-cols-2 gap-x-6 gap-y-5 border-b border-ligne py-8 lg:grid-cols-4">
          {badges.map(({ icon: Icon, label, sub }) => (
            <li key={label} className="flex items-start gap-3">
              <Icon className="mt-px h-[22px] w-[22px] flex-shrink-0" strokeWidth={1.7} aria-hidden="true" />
              <div>
                <p className="font-semibold leading-snug">{label}</p>
                <p className="text-[14px] leading-snug text-ink-mute">{sub}</p>
              </div>
            </li>
          ))}
        </ul>

        {/* Remplace la fenêtre « -5 % » (24/12/2026) : rien ne coupe plus la lecture. */}
        <div className="grid gap-x-8 gap-y-6 border-b border-ligne py-8 md:grid-cols-2">
          {CAGNOTTE_OUVERTE && (
            <p className="max-w-md leading-relaxed">
              <strong className="font-semibold">3&nbsp;€ offerts dans ta cagnotte à ton premier achat</strong>, avec ton numéro.
              Ensuite, 3&nbsp;% de chaque achat te reviennent.{' '}
              <Link href="/cagnotte" className="underline underline-offset-[3px]">
                Comment ça marche
              </Link>
            </p>
          )}
          <InscriptionEmails />
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-9 py-11 lg:grid-cols-[1.5fr_1fr_1fr_1.2fr] lg:gap-8">
          <div className="col-span-2 lg:col-span-1">
            {/* Le logo vert, inchangé : ici, sur l'onglet et sur les documents. */}
            <Link href="/" className="mb-3 inline-flex min-h-[44px] items-center">
              <Image
                src="/assets/logos/logo-v2-horizontal.png"
                alt="BodyStart Nutrition"
                width={155}
                height={50}
                className="h-11 w-auto"
              />
            </Link>
            <p className="max-w-xs leading-relaxed text-ink-mute">
              Compléments sport et santé, conseillés à Coignières, livrés partout en France.
            </p>
            {/* Instagram seul : pas de compte Facebook ni TikTok prêt (spec §3.10). */}
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 font-medium underline-offset-[3px] hover:underline"
            >
              <InstagramIcon className="h-[22px] w-[22px]" />
              Instagram
            </a>
          </div>

          <div>
            <h3 className={TITRE_COLONNE}>Boutique</h3>
            <ul>
              {boutique.map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className={LIEN}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className={TITRE_COLONNE}>Aide</h3>
            <ul>
              {FOOTER_LINKS.compte.map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className={LIEN}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-2 lg:col-span-1">
            <h3 className={TITRE_COLONNE}>Notre boutique</h3>
            <p className="pt-1.5 leading-relaxed text-ink-mute">
              8 Rue du Pont des Landes
              <br />
              78310 Coignières
            </p>
            <a href="tel:+33761847580" className={LIEN}>
              07 61 84 75 80
            </a>
            <p className="leading-relaxed text-ink-mute">Du lundi au samedi, 11&nbsp;h à 19&nbsp;h, jours fériés compris</p>
            {/* Horaires des fêtes (lib/fermetures) : exception aux jours fériés, retirée seule le 01/01 au soir. */}
            {fetes && (
              <Link
                href="/stores#horaires-fetes"
                className="flex min-h-[44px] items-center font-semibold underline underline-offset-[3px]"
              >
                {fetes}
              </Link>
            )}
            <Link href="/complements-alimentaires-coignieres" className={LIEN}>
              Compléments alimentaires à Coignières
            </Link>
            <Link href="/complements-alimentaires-yvelines" className={LIEN}>
              Compléments alimentaires dans les Yvelines
            </Link>
            <h3 className={`${TITRE_COLONNE} mt-5`}>Nos marques</h3>
            <ul>
              {PAGES_MARQUES.map((m) => (
                <li key={m.slug}>
                  <Link href={`/marques/${m.slug}`} className={LIEN}>
                    {m.vendor}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 border-t border-ligne pb-7 pt-3 text-[14px] text-ink-mute">
          <p className="py-2">© {new Date().getFullYear()} BodyStart Nutrition. Tous droits réservés.</p>
          {FOOTER_LINKS.legal.map((link) => (
            <Link key={link.label} href={link.href} className="inline-flex min-h-[44px] items-center hover:text-ink">
              {link.label}
            </Link>
          ))}
          <CookieSettingsButton className="inline-flex min-h-[44px] items-center hover:text-ink" />
        </div>
      </div>
    </footer>
  )
}
