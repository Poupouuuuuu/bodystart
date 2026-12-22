// STANDBY 2026-05-23 : coaching + vetements masques de la nav
// (cf. tech-specs/site-rewrite-copy-v1.md §2 et brief recentrage)
// Logique `isCoaching` retiree : tout le site est desormais nutrition-only.
// Switcher d'univers retire au profit d'un bandeau promo simple.
'use client'

import Link from 'next/link'
import Image from '@/components/ui/Image'
import { useState, useEffect, useRef } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { ShoppingBag, X, ChevronDown, Search, User, Loader2 } from 'lucide-react'
import { useCart } from '@/hooks/useCart'
import { useCustomer } from '@/context/CustomerContext'
import { cn, formatPrice } from '@/lib/utils'
import type { ShopifyCollection } from '@/lib/shopify/types'
import { RAYONS_VISIBLES } from '@/lib/menu'
import { FREE_SHIPPING_LABEL } from '@/lib/shipping'
import {
  COOKIE_APERCU_SAISON,
  cssSaison,
  dateSaison,
  lireApercu,
  periodeActive,
  periodeDeRang,
  periodeDuTheme,
  prochainChangement,
  type ApercuSaison,
  type PeriodeSaison,
} from '@/lib/saison'
import DecorSaison from './DecorSaison'
import PanneauRayons from './PanneauRayons'
import LogoSaison from '@/components/saison/LogoSaison'

type SearchResult = {
  id: string
  handle: string
  title: string
  image: string | null
  price: string
  currency: string
  /** Les variantes n'ont pas toutes le même prix : « dès ». */
  from?: boolean
  availableForSale?: boolean
  /** « whey vanille » : variante trouvée, la fiche s'ouvre dessus (?variant=). */
  variantId?: string | null
  variantTitle?: string | null
}

interface HeaderProps {
  collections?: ShopifyCollection[]
  /** Mode saison : périodes du metafield bodystart.saison (lib/saison). */
  saison?: PeriodeSaison[]
  /** Rang dans `saison` de la période rendue par le serveur (HTML en cache), -1 : aucune (lib/saison, indexPeriode). */
  rangServeur?: number
  /** Thème forcé sur la preview (cookie de `?saison=`), null en production. */
  apercu?: ApercuSaison | null
  /** Hors production : ?saison_date=AAAA-MM-JJ force la date, ?saison= le
   * thème (black-week, noel, halloween, aucun ; auto pour revenir aux dates). */
  previsualisation?: boolean
  /** La carte cadeau est publiée : son lien peut entrer dans le menu. */
  carteCadeau?: boolean
}

/** Icônes de l'en-tête. */
const ICONE = 'h-[23px] w-[23px]'

export default function Header({ saison = [], rangServeur = -1, apercu = null, previsualisation = false, carteCadeau = false }: HeaderProps) {
  const [menuOuvert, setMenuOuvert] = useState(false)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<SearchResult[]>([])
  const [searchTotal, setSearchTotal] = useState(0)
  const [isSearching, setIsSearching] = useState(false)
  // Hauteur des résultats visible au-dessus du clavier (visualViewport).
  const [hauteurResultats, setHauteurResultats] = useState<number | null>(null)

  const { totalQuantity, openCart } = useCart()
  const { isLoggedIn, customer } = useCustomer()
  const router = useRouter()
  const pathname = usePathname()
  const searchInputRef = useRef<HTMLInputElement>(null)
  const searchResultsRef = useRef<HTMLDivElement>(null)

  // Mode saison : le serveur rend la période active à l'heure du rendu (HTML
  // en cache jusqu'à 15 min) ; le navigateur la recalcule à l'heure pile et
  // rebascule tout seul à la prochaine borne, sans recharger. On garde la
  // période elle-même, pas seulement son thème : deux périodes peuvent avoir
  // le même thème (bug du 16/11/2026, l'annonce des coffrets aurait affiché
  // le texte de la fermeture du 11/11). Premier rendu : la période du serveur,
  // à l'identique et sans lire l'heure (sinon erreur d'hydratation 418 quand
  // l'heure du navigateur tombe dans une autre période, 27/11/2026) ; l'effet
  // ci-dessous passe ensuite à celle de l'heure du navigateur.
  const [periode, setPeriode] = useState<PeriodeSaison | null>(() => periodeDeRang(saison, rangServeur))
  const theme = periode?.theme ?? null
  useEffect(() => {
    if (saison.length === 0) return
    // Preview : thème forcé par ?saison= (puis par le cookie, rendu serveur).
    const force = (previsualisation && lireApercu(new URLSearchParams(window.location.search).get('saison'))) || apercu
    if (force) {
      setPeriode(force === 'aucun' ? null : periodeDuTheme(saison, force, new Date()))
      return
    }
    const forcee = previsualisation ? new URLSearchParams(window.location.search).get('saison_date') : null
    if (forcee) {
      setPeriode(periodeActive(saison, dateSaison(forcee, previsualisation)))
      return
    }
    let minuterie: ReturnType<typeof setTimeout> | undefined
    const maj = () => {
      const now = new Date()
      setPeriode(periodeActive(saison, now))
      const prochain = prochainChangement(saison, now)
      const delai = prochain ? prochain.getTime() - now.getTime() : null
      // setTimeout plafonne à ~24 j ; au-delà, la page aura été rechargée.
      if (delai !== null && delai < 24 * 3600 * 1000) minuterie = setTimeout(maj, delai + 500)
    }
    maj()
    return () => clearTimeout(minuterie)
  }, [saison, previsualisation, apercu])

  // Preview : ?saison=black-week pose le cookie lu par le serveur (déco de
  // l'accueil, CSS du thème, pied de page), puis recharge le rendu serveur.
  // Il reste pour les pages suivantes ; ?saison=auto le retire.
  useEffect(() => {
    if (!previsualisation) return
    const demande = new URLSearchParams(window.location.search).get('saison')
    if (demande === null) return
    const voulu = lireApercu(demande)
    const actuel = lireApercu(document.cookie.match(new RegExp(`(?:^|; )${COOKIE_APERCU_SAISON}=([^;]*)`))?.[1])
    if (voulu === actuel || (voulu === null && demande !== 'auto')) return
    document.cookie = voulu
      ? `${COOKIE_APERCU_SAISON}=${voulu}; path=/; max-age=86400; samesite=lax; secure`
      : `${COOKIE_APERCU_SAISON}=; path=/; max-age=0; samesite=lax; secure`
    router.refresh()
  }, [previsualisation, router])

  // Mobile (bug du 17/10/2026) : le clavier restait ouvert et cachait les
  // résultats. Il se ferme sur Entrée/« Rechercher » et dès qu'on fait défiler
  // la liste.
  const fermerClavier = () => {
    if (document.activeElement === searchInputRef.current) searchInputRef.current?.blur()
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // A11y : le dropdown recherche replié (max-h-0 opacity-0) reste dans le DOM —
  // sans inert, son input et ses liens restaient tabbables invisibles.
  // UN SEUL effet inert+focus, dans CET ordre : retirer inert PUIS focus —
  // focus() sur un élément encore inert est silencieusement ignoré (bug attrapé
  // en review : deux effets séparés cassaient l'autofocus à l'ouverture).
  const searchPanelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const panel = searchPanelRef.current
    if (!panel) return
    if (isSearchOpen) {
      panel.removeAttribute('inert')
      searchInputRef.current?.focus()
    } else {
      panel.setAttribute('inert', '')
    }
  }, [isSearchOpen])

  // Live search avec debounce 200ms
  useEffect(() => {
    const q = searchQuery.trim()
    if (q.length < 2) {
      setSearchResults([])
      setSearchTotal(0)
      setIsSearching(false)
      return
    }
    setIsSearching(true)
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/search?q=' + encodeURIComponent(q), {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error()
        const data = await res.json()
        setSearchResults(data.results ?? [])
        setSearchTotal(data.total ?? data.results?.length ?? 0)
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchResults([])
          setSearchTotal(0)
        }
      } finally {
        setIsSearching(false)
      }
    }, 200)

    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [searchQuery])

  // Reset search en fermeture / changement de page
  useEffect(() => {
    if (!isSearchOpen) {
      setSearchQuery('')
      setSearchResults([])
      setSearchTotal(0)
    }
  }, [isSearchOpen])

  // Liste des résultats lisible au-dessus du clavier : sur iOS, le clavier ne
  // réduit pas la fenêtre (85vh débordait dessous), seul visualViewport le
  // sait. La liste s'arrête au bord haut du clavier tant qu'il est ouvert.
  const afficheResultats = isSearchOpen && searchQuery.trim().length >= 2
  useEffect(() => {
    const vv = window.visualViewport
    if (!afficheResultats || !vv) {
      setHauteurResultats(null)
      return
    }
    const maj = () => {
      const haut = searchResultsRef.current?.getBoundingClientRect().top ?? 0
      setHauteurResultats(Math.max(160, Math.floor(vv.offsetTop + vv.height - haut - 8)))
    }
    maj()
    vv.addEventListener('resize', maj)
    vv.addEventListener('scroll', maj)
    return () => {
      vv.removeEventListener('resize', maj)
      vv.removeEventListener('scroll', maj)
    }
  }, [afficheResultats])

  useEffect(() => {
    setIsSearchOpen(false)
    // Le Header vit dans le layout : son state survit aux navigations. Sans
    // cette ligne, naviguer via le LOGO (seul lien sans onClick de fermeture)
    // laissait le menu déplié par-dessus la nouvelle page.
    setMenuOuvert(false)
  }, [pathname])

  return (
    // data-defile : page défilée (le décor de saison sous l'en-tête, comme la
    // guirlande de Noël, s'efface pour ne pas couvrir le contenu).
    <header
      data-defile={scrolled || undefined}
      className="sticky top-0 z-50"
    >
      {/* ─── Bandeau promo (top bar) ─── Mode saison (lib/saison) : même
          bandeau, texte, lien et couleurs de la période ; liseré accent_2 en
          ombre intérieure (hauteur inchangée) ; décor aux deux bouts. */}
      {periode ? (
        <div
          className="relative z-50"
          style={{ backgroundColor: periode.accent, color: periode.texteSurAccent, boxShadow: `inset 0 -2px 0 ${periode.accent2}` }}
          data-saison={periode.theme}
        >
          <style>{cssSaison(periode)}</style>
          <div className="container relative">
            <DecorSaison decor={periode.decor} />
            {periode.lien ? (
              <Link
                href={periode.lien}
                className={cn('block text-center text-[12px] leading-snug sm:text-[13px] font-semibold py-[9px] underline-offset-2 hover:underline', periode.decor && 'px-8 sm:px-10')}
              >
                {periode.texte}
              </Link>
            ) : (
              <p className={cn('text-center text-[12px] leading-snug sm:text-[13px] font-semibold py-[9px]', periode.decor && 'px-8 sm:px-10')}>{periode.texte}</p>
            )}
          </div>
        </div>
      ) : (
        <p className="relative z-50 bg-ink px-4 py-[9px] text-center text-[13px] leading-snug text-white">
          Retrait gratuit<span className="max-sm:hidden"> en boutique</span> à Coignières. Livraison offerte{' '}
          {FREE_SHIPPING_LABEL}.
        </p>
      )}

      {/* ─── Header principal ─── */}
      {/* saison-entete, saison-lien-nav : liseré et soulignés du thème pendant
          une période décorée (lib/saison, CSS_THEME), rien hors période. */}
      <div className="saison-entete relative z-40 border-b border-ligne bg-white">
        <nav
          aria-label="Principale"
          className="pleine-largeur grid h-[60px] grid-cols-[1fr_auto_1fr] items-center gap-4 md:h-[68px]"
        >
          <div className="flex min-w-0 items-center gap-5 min-[1200px]:gap-6">
            <PanneauRayons
              ouvert={menuOuvert}
              setOuvert={(ouvert) => {
                if (ouvert) setIsSearchOpen(false) // exclusion mutuelle avec la recherche
                setMenuOuvert(ouvert)
              }}
              pathname={pathname}
              connecte={isLoggedIn}
              carteCadeau={carteCadeau}
            />
            <div className="hidden items-center gap-5 min-[1061px]:flex min-[1200px]:gap-6">
              {RAYONS_VISIBLES.map((item) => {
                const active = pathname === item.href
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'saison-lien-nav whitespace-nowrap border-b-2 py-3 text-[15px] font-medium',
                      active ? 'border-ink' : 'border-transparent hover:border-ink'
                    )}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </div>
          </div>

          {/* Ferme le menu même si on est DÉJÀ sur '/' (l'effet [pathname] ne
              se déclenche pas quand le pathname ne change pas). Le logo vert
              reste au pied de page. */}
          <Link
            href="/"
            aria-label="BodyStart Nutrition, accueil"
            className="mot-marque relative flex min-h-[44px] items-center text-[21px] md:text-[25px]"
            onClick={() => setMenuOuvert(false)}
          >
            BODYSTART
            <LogoSaison theme={theme} />
          </Link>

          <div className="-mr-2.5 flex items-center justify-end md:gap-1">
            <button
              onClick={() => {
                // Exclusion mutuelle avec le menu : les deux panneaux s'ouvrent au
                // même endroit, sous l'en-tête.
                setMenuOuvert(false)
                setIsSearchOpen(!isSearchOpen)
              }}
              className="grid h-11 w-11 place-items-center"
              aria-label="Rechercher"
              aria-expanded={isSearchOpen}
            >
              {isSearchOpen ? <X className={ICONE} strokeWidth={1.7} /> : <Search className={ICONE} strokeWidth={1.7} />}
            </button>

            {/* Sous 380 px, pas la place : le compte est dans le menu. */}
            <Link
              href={isLoggedIn ? '/account' : '/login'}
              className="hidden h-11 w-11 place-items-center min-[380px]:grid"
              aria-label={isLoggedIn ? 'Mon compte' : 'Connexion'}
            >
              {isLoggedIn && customer?.firstName ? (
                <span className="grid h-7 w-7 place-items-center rounded-rond bg-ink text-[13px] font-semibold text-white">
                  {customer.firstName[0].toUpperCase()}
                </span>
              ) : (
                <User className={ICONE} strokeWidth={1.7} />
              )}
            </Link>

            {/* Panier : ferme le menu d'abord, sinon il restait déplié
                DERRIÈRE le drawer et réapparaissait à sa fermeture */}
            <button
              onClick={() => {
                setMenuOuvert(false)
                openCart()
              }}
              className="relative grid h-11 w-11 place-items-center"
              aria-label={
                totalQuantity > 0
                  ? `Ouvrir le panier, ${totalQuantity} article${totalQuantity > 1 ? 's' : ''}`
                  : 'Ouvrir le panier'
              }
            >
              <ShoppingBag className={ICONE} strokeWidth={1.7} />
              {totalQuantity > 0 && (
                <span className="absolute right-0.5 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-rond bg-achat px-[5px] text-[11.5px] font-bold leading-none text-white">
                  {totalQuantity > 99 ? '99+' : totalQuantity}
                </span>
              )}
            </button>
          </div>
        </nav>

        {/* ─── Inline Search Dropdown ─── */}
        <div
          ref={searchPanelRef}
          className={cn(
            "absolute left-0 w-full border-b transition-[max-height,opacity] duration-300 ease-out z-30 bg-white border-ligne",
            isSearchOpen ? "max-h-[85vh] opacity-100" : "max-h-0 opacity-0 overflow-hidden"
          )}
          style={{ top: '100%' }}
        >
          <div className="container max-w-5xl mx-auto pt-5 pb-2">
            <form
              className="relative"
              onSubmit={(e) => {
                e.preventDefault()
                fermerClavier()
                const q = searchQuery.trim()
                if (q) {
                  setIsSearchOpen(false)
                  router.push('/search?q=' + encodeURIComponent(q))
                }
              }}
            >
              <div className="relative">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-ink-mute" />
                <input
                  ref={searchInputRef}
                  type="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher un produit, une marque, un objectif..."
                  aria-label="Rechercher un produit"
                  className="w-full text-base font-medium py-4 pl-14 pr-14 outline-none border transition-colors bg-white border-ink-mute text-ink focus:border-ink focus:shadow-[inset_0_0_0_1px_rgb(var(--color-ink))] placeholder-ink-mute [&::-webkit-search-cancel-button]:hidden"
                />
                {isSearching ? (
                  <Loader2 className="absolute right-5 top-1/2 -translate-y-1/2 w-5 h-5 animate-spin text-fresh" />
                ) : searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-4 top-1/2 -translate-y-1/2 p-1.5 rounded-full transition-colors text-ink-mute hover:bg-sage"
                    aria-label="Effacer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Zone scrollable des résultats */}
          {searchQuery.trim().length >= 2 && (
            <div
              ref={searchResultsRef}
              onTouchMove={fermerClavier}
              onScroll={fermerClavier}
              className="overflow-y-auto overscroll-contain"
              style={{
                maxHeight:
                  hauteurResultats !== null
                    ? `min(calc(85vh - 110px), ${hauteurResultats}px)`
                    : 'calc(85vh - 110px)',
              }}
            >
              <div className="container max-w-5xl mx-auto pb-6">
                {searchResults.length > 0 ? (
                  <>
                    <p className="mb-4 text-[14px] text-ink-mute">
                      {searchTotal} produit{searchTotal > 1 ? 's' : ''} trouvé{searchTotal > 1 ? 's' : ''}
                    </p>
                    <div className="grid grid-cols-2 gap-x-[3px] gap-y-5 md:grid-cols-3">
                      {searchResults.map((result) => (
                        <Link
                          key={result.id}
                          href={`/products/${result.handle}${result.variantId ? `?variant=${result.variantId}` : ''}`}
                          onClick={() => setIsSearchOpen(false)}
                          className="group relative flex flex-col"
                        >
                          <div className="relative aspect-square overflow-hidden bg-sage">
                            {result.availableForSale === false && (
                              <span className="absolute top-2 left-2 z-10 bg-white px-2 py-1 text-[13px] font-semibold leading-tight text-ink">
                                Épuisé
                              </span>
                            )}
                            {result.image ? (
                              <Image
                                src={result.image}
                                alt={result.title}
                                fill
                                sizes="(min-width: 768px) 200px, 50vw"
                                className={cn("object-contain p-3", result.availableForSale === false && "opacity-60")}
                              />
                            ) : (
                              <div className="absolute inset-0 flex items-center justify-center">
                                <Search className="w-8 h-8 text-spruce/20" />
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col gap-0.5 py-2 pr-2">
                            <p className="line-clamp-2 text-[15px] font-semibold leading-snug underline-offset-[3px] group-hover:underline">
                              {result.title}
                            </p>
                            {result.variantTitle && (
                              <p className="line-clamp-1 text-[14px] text-ink-mute">{result.variantTitle}</p>
                            )}
                            <p className="mt-0.5 text-[15px] font-semibold">
                              {result.from && <span className="mr-1 font-medium text-ink-mute">dès</span>}
                              {formatPrice({ amount: result.price, currencyCode: result.currency })}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>

                    {searchTotal > searchResults.length && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsSearchOpen(false)
                          router.push('/search?q=' + encodeURIComponent(searchQuery.trim()))
                        }}
                        className="w-full mt-6 flex items-center justify-center gap-2 text-sm font-semibold py-4 rounded-full transition-colors bg-fresh text-white hover:bg-fresh-deep"
                      >
                        Voir les {searchTotal} résultats
                        <ChevronDown className="w-4 h-4 -rotate-90" />
                      </button>
                    )}
                  </>
                ) : (
                  !isSearching && (
                    <div className="text-center py-12">
                      <p className="mb-1 text-[16px] font-semibold">
                        Aucun produit trouvé
                      </p>
                      <p className="text-[15px] text-ink-mute">
                        Essaie avec un autre mot-clé
                      </p>
                    </div>
                  )
                )}
              </div>
            </div>
          )}
        </div>
      </div>

    </header>
  )
}
