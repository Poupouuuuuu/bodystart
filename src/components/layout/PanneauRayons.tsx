'use client'

/**
 * Bouton « Rayons » et son panneau pleine largeur (menu validé le 22/12/2026).
 * Le même sur téléphone et sur ordinateur : trois traits seuls sous 1 060 px.
 *
 * - Fermeture : clic ou tabulation hors du panneau, Échap (le focus revient sur
 *   le bouton), lien choisi, changement de page (dans le Header).
 * - Le panneau suit le bouton dans le HTML : au clavier, on passe du bouton aux
 *   rayons. Fermé, il reste dans le HTML avec `hidden` : ses liens sont dans la
 *   page servie, sans être visibles ni atteignables au clavier.
 */
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { MapPin, Menu, Navigation, Phone, X } from 'lucide-react'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { ACCESSOIRES, LIEN_CAGNOTTE, LIEN_CARTE_CADEAU, RAYONS_MENU, type LienMenu } from '@/lib/menu'
import { BODY_START_STORES } from '@/lib/shopify/types'
import { GOOGLE_DIRECTIONS_URL } from '@/lib/store-info'

const STORE = BODY_START_STORES.find((s) => s.isActive) ?? BODY_START_STORES[0]
// « 07 61 84 75 80 » → tel:+33761847580
const STORE_TEL = `tel:+33${STORE.phone.replace(/\s/g, '').replace(/^0/, '')}`

const LIEN_AIDE = 'flex min-h-[44px] items-center text-[15px] font-semibold underline-offset-[3px] hover:underline md:text-[16px] lg:min-h-[40px]'

interface Props {
  ouvert: boolean
  setOuvert: (ouvert: boolean) => void
  pathname: string
  connecte: boolean
  carteCadeau: boolean
}

export default function PanneauRayons({ ouvert, setOuvert, pathname, connecte, carteCadeau }: Props) {
  const zone = useRef<HTMLDivElement>(null)
  const bouton = useRef<HTMLButtonElement>(null)
  // Bas de l'en-tête à l'ouverture : le panneau défile dans la hauteur restante.
  const [bas, setBas] = useState(100)
  const fermer = useCallback(() => setOuvert(false), [setOuvert])

  useEffect(() => {
    if (!ouvert) return
    const mesurer = () => setBas(Math.round(bouton.current?.closest('header')?.getBoundingClientRect().bottom ?? 100))
    const dehors = (e: Event) => {
      if (!zone.current?.contains(e.target as Node)) fermer()
    }
    const echap = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      fermer()
      bouton.current?.focus()
    }
    mesurer()
    // pointerdown : sur iPhone, un clic dans le vide n'arrive pas à document.
    document.addEventListener('pointerdown', dehors)
    document.addEventListener('focusin', dehors)
    document.addEventListener('keydown', echap)
    window.addEventListener('resize', mesurer)
    return () => {
      document.removeEventListener('pointerdown', dehors)
      document.removeEventListener('focusin', dehors)
      document.removeEventListener('keydown', echap)
      window.removeEventListener('resize', mesurer)
    }
  }, [ouvert, fermer])

  const aide: LienMenu[] = [
    { label: 'Aide-moi à choisir', href: '/conseil' },
    { label: 'Guides nutrition', href: '/blog' },
    { label: 'Livraison et retours', href: '/livraison' },
  ]
  const boutique: LienMenu[] = [
    { label: 'La boutique à Coignières', href: '/stores' },
    ...(carteCadeau ? [LIEN_CARTE_CADEAU] : []),
    ACCESSOIRES,
    ...(CAGNOTTE_OUVERTE ? [LIEN_CAGNOTTE] : []),
    { label: 'Mon compte', href: connecte ? '/account' : '/login' },
  ]

  return (
    <>
      <div ref={zone}>
        <button
          ref={bouton}
          type="button"
          onClick={() => setOuvert(!ouvert)}
          aria-expanded={ouvert}
          aria-controls="panneau-rayons"
          className="group -ml-2.5 flex h-11 min-w-11 items-center justify-center gap-[9px] text-[15px] font-[650] min-[1061px]:ml-0"
        >
          {ouvert ? (
            <X className="h-[23px] w-[23px]" strokeWidth={1.7} aria-hidden="true" />
          ) : (
            <Menu className="h-[23px] w-[23px]" strokeWidth={1.7} aria-hidden="true" />
          )}
          <span className="border-b-2 border-transparent py-2 group-hover:border-ink group-aria-expanded:border-ink max-[1060px]:sr-only">
            Rayons
          </span>
        </button>

        <div
          id="panneau-rayons"
          hidden={!ouvert}
          style={{ maxHeight: `calc(100dvh - ${bas}px)` }}
          className="absolute inset-x-0 top-full z-40 overflow-y-auto overscroll-contain border-b border-ligne bg-white"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('a')) fermer()
          }}
        >
          <div className="pleine-largeur grid grid-cols-2 gap-x-4 gap-y-6 pb-8 pt-3 md:grid-cols-[minmax(0,2.3fr)_minmax(0,1fr)_minmax(0,1fr)] md:gap-x-[clamp(24px,4vw,64px)] md:py-[clamp(24px,3vw,44px)]">
            <ul className="col-span-2 md:col-span-1 md:columns-2 md:gap-x-[clamp(20px,3vw,48px)]" aria-label="Tous les rayons">
              {RAYONS_MENU.map((r) => (
                <li key={r.href} className="break-inside-avoid max-md:border-b max-md:border-ligne">
                  <Link
                    href={r.href}
                    aria-current={pathname === r.href ? 'page' : undefined}
                    className="titre-section flex min-h-[52px] items-center text-[26px] decoration-2 underline-offset-[5px] hover:underline aria-[current=page]:underline md:min-h-[44px] md:py-1.5 md:text-[clamp(22px,2vw,31px)]"
                  >
                    {r.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div>
              <p className="mb-1 text-[14px] text-ink-mute">Besoin d&apos;un coup de main</p>
              <ul>
                {aide.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={LIEN_AIDE}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 text-[14px] text-ink-mute">BodyStart</p>
              <ul>
                {boutique.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={LIEN_AIDE}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Téléphone : appeler ou venir, sans quitter le menu. */}
            <div className="col-span-2 rounded-carte bg-sage p-4 md:hidden">
              <p className="flex items-start gap-2 text-[15px] font-semibold">
                <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
                {STORE.address}, Coignières
              </p>
              <p className="mt-1 pl-6 text-[14px] text-ink-mute">Du lundi au samedi, 11&nbsp;h à 19&nbsp;h, jours fériés compris</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <a
                  href={STORE_TEL}
                  className="press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-bouton bg-ink px-4 text-[15px] font-semibold text-white"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  Appeler
                </a>
                <a
                  href={GOOGLE_DIRECTIONS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-bouton border border-contour bg-white px-4 text-[15px] font-semibold text-ink"
                >
                  <Navigation className="h-4 w-4" aria-hidden="true" />
                  Itinéraire
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Voile sur le reste de la page, l'en-tête reste net. */}
      {ouvert && <div aria-hidden="true" className="fixed inset-x-0 bottom-0 z-30 bg-ink/45" style={{ top: bas }} />}
    </>
  )
}
