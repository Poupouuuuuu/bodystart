'use client'

import { useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react'
import { Check, Minus, Plus } from 'lucide-react'
import { formatPrice, cn } from '@/lib/utils'
import { formatPoids } from '@/lib/typo'
import { GOOGLE_LISTING_URL, GOOGLE_RATING, type GoogleRating } from '@/lib/store-info'
import { COLISSIMO, FREE_SHIPPING_LABEL, MONDIAL_RELAY, formatShippingPrice } from '@/lib/shipping'
import { useCart } from '@/hooks/useCart'
import ProductGalleryV2 from './ProductGalleryV2'
import BundleGalleryV2 from './BundleGalleryV2'
import BundleSelectorsV2 from './BundleSelectorsV2'
import ChoixVariante, { ChoixOptions } from './ChoixVariante'
import FilArianeV2 from './FilArianeV2'
import StockAlertForm from './StockAlertForm'
import { getBundleComponentDetailsFromVariant, getCompleteBundleVariants, pickInitialBundleVariant } from '@/lib/shopify/bundle'
import { initialImageIndex, libelleVariante, pickDefaultVariant, pickOpeningVariant, variantFromSearch } from '@/lib/product-variant'
import { construireChoix, gidVariante, parfumEnStock, photoDe } from '@/lib/choix-carte'
import TrackViewItem from '@/components/analytics/TrackViewItem'
import { discountPctOf } from '@/lib/product-price'
import { mentionCadeauFiche, type CadeauFiche } from '@/lib/paliers'
import { VALIDITE_CARTE } from '@/lib/carte-cadeau'
import { useArrivee } from '@/hooks/useArrivee'
import { useQuandRetrait } from '@/hooks/useQuandRetrait'
import type { Rayon } from '@/lib/rayon-fiche'
import type { ShopifyImage, ShopifyProductVariant, BodyStartStore } from '@/lib/shopify/types'

/** Prix ramenés au kilo et à la dose, calculés par la page (lib/dose-fiche). */
export interface MesuresVariante {
  kilo: string | null
  dose: string | null
}

interface BuyBoxV2Props {
  images: ShopifyImage[]
  variants: ShopifyProductVariant[]
  title: string
  /** Handle Shopify : identifiant produit pour GA (view_item). */
  handle: string
  /** Type de produit Shopify : catégorie pour Meta (ViewContent). */
  productType?: string | null
  /** Rayon du fil d'Ariane (lib/rayon-fiche), le même que dans le JSON-LD. */
  rayon?: Rayon | null
  activeStore?: BodyStartStore
  /**
   * gid du produit — sert au fetch CLIENT du stock boutique par variante
   * (/api/inventory?productId=…&locationId=…). La page est en ISR : le stock
   * C&C reste temps réel car il est chargé au montage, pas au rendu serveur.
   */
  productId?: string
  benefits?: string[]
  /**
   * Jusqu'à 3 points forts sous le prix, tirés de la description Shopify par
   * la page (lib/points-forts). Vide : bloc absent.
   */
  pointsForts?: string[]
  /** Format du produit (métachamp Shopify), affiché quand il n'y a pas de format à choisir. */
  format?: string | null
  /** Marque (vendor Shopify), à la fin du fil d'Ariane. */
  vendor?: string | null
  /**
   * Si true, on bascule en mode bundle : galerie gauche = BundleGalleryV2
   * (grille des composants sur fond vegetal, dynamique selon la variante
   * de bundle selectionnee) + selecteurs par composant via BundleSelectorsV2.
   * La logique d'achat (panier, sticky bar) reste exactement la meme.
   *
   * On derive les details bundle dynamiquement de selectedVariant en
   * interne (image variant-specific, format, etc.).
   */
  isBundle?: boolean
  /** Handles des composants sans fiche sur le site : affichés sans lien. */
  composantsSansFiche?: string[]
  /**
   * Note produit REELLE (metafields reviews.rating / rating_count ecrits par
   * l'app d'avis, ex. Judge.me). null tant qu'aucune app n'est installee :
   * on affiche alors la note Google de la boutique.
   */
  rating?: { ratingValue: number; reviewCount: number } | null
  /** Note Google de la boutique (métachamps Shopify, lue par la page). */
  googleRating?: GoogleRating
  /** Dernier élément du fil d'Ariane imposé par la page (ex. « Coffrets de Noël »), à la place de la marque. */
  surTitre?: { label: string; href: string } | null
  /** Coffret : sa photo en tête de galerie, avant les composants (cf. BundleGalleryV2). */
  photoCoffret?: ShopifyImage | null
  /** Pack : son image principale en tête de galerie, à la place des pots empilés (cf. BundleGalleryV2). */
  imagePack?: ShopifyImage | null
  /** Texte alternatif des images de la galerie (lib/alt-produit), sinon le titre. */
  altImages?: string
  /** Black Week : palier qui offre une variante de cette fiche (mention sous le prix). */
  cadeauFiche?: CadeauFiche | null
  /**
   * Carte cadeau Shopify (lib/carte-cadeau) : « Montant » au lieu du format, pas
   * de quantité (une par commande), ni livraison, ni retrait, ni retour, ni
   * stock en boutique (il n'est pas suivi : la fiche disait « Indisponible »).
   */
  carteCadeau?: boolean
  /** Produit arrêté (lib/produit-arrete) : plus rien en stock, il ne revient pas. */
  arrete?: boolean
  /** Prix au kilo et à la dose, par variante (gid). */
  mesures?: Record<string, MesuresVariante>
  /** Numéro de la variante du lien (?variant=), connu du serveur sur la route /v/. */
  varianteDuLien?: string
  /** Chiffres clés et volets, rendus par le serveur : sous la photo sur ordinateur, sous l'achat sur téléphone. */
  children?: ReactNode
}

const LISTE = 'mt-5 text-[15px] leading-snug [&>li]:border-t [&>li]:border-ligne [&>li]:py-2.5'
const LIEN_AVIS = 'inline-flex min-h-[44px] items-center text-[15px] underline underline-offset-[3px]'

/**
 * Haut de la fiche (style 2027, maquette validée par l'utilisateur le
 * 22/12/2026) : grande photo à gauche, achat à droite qui suit le défilement.
 *
 * - Parfum, format, photo et « Dispo en … » : mêmes règles que la carte
 *   (lib/choix-carte), la fiche s'ouvre sur le même format qu'elle.
 * - Stock : « En stock » seulement si Shopify le dit, jamais de quantité ni de
 *   compte à rebours (décision de l'utilisateur ; avant : « Plus que 3 »).
 * - Achat unique, pas d'abonnement.
 */
export default function BuyBoxV2({
  images,
  variants,
  title,
  handle,
  productType = null,
  rayon = null,
  activeStore,
  productId,
  benefits = [],
  pointsForts = [],
  format = null,
  vendor = null,
  isBundle = false,
  composantsSansFiche = [],
  rating = null,
  googleRating = GOOGLE_RATING,
  surTitre = null,
  photoCoffret = null,
  imagePack = null,
  altImages,
  cadeauFiche = null,
  carteCadeau = false,
  arrete = false,
  mesures = {},
  varianteDuLien,
  children,
}: BuyBoxV2Props) {
  // Parfums et formats, comme sur la carte. null : une variante, un pack, ou des
  // options qui ne sont ni un parfum ni un format (ChoixOptions prend le relais).
  const choix = useMemo(
    () => (isBundle ? null : construireChoix(variants, { imagePrincipale: images[0]?.url, libelleFormat: formatPoids })),
    [isBundle, variants, images]
  )
  // Photo d'une variante dans la galerie, et ce qu'il faut en dire quand ce
  // n'est pas la sienne (« Photo du format 810 g »).
  const photoVariante = useCallback(
    (v: ShopifyProductVariant): { index: number; mention: string | null } => {
      const indice = (url: string | null | undefined) => (url ? images.findIndex((img) => img.url === url) : -1)
      if (!choix) return { index: indice(v.image?.url), mention: null }
      const photo = photoDe(choix, v.id.split('/').pop() ?? null)
      return {
        index: Math.max(0, indice(photo.url)),
        mention: photo.autreFormat
          ? `Photo du format ${photo.autreFormat}`
          : photo.autreParfum
            ? 'Photo d\u2019un autre parfum'
            : null,
      }
    },
    [choix, images]
  )

  // Variante d'ouverture (rendu serveur) : celle du lien ?variant= si elle est
  // connue (route /products/[handle]/v/[variante]), sinon :
  // - bundle : une variante COMPLÈTE (composants tous présents), pour ne pas
  //   afficher un prix / une galerie issus d'une combinaison cassée (ex Sub
  //   Zero chocolate-muffin 810g qui n'existe pas) ;
  // - sinon le parfum montré sur la carte, dans son plus petit format en stock :
  //   le prix annoncé dans les listes (lib/product-variant).
  // - carte cadeau : le premier montant, pas le plus grand.
  const [openingVariant] = useState<ShopifyProductVariant>(
    () =>
      variantFromSearch(isBundle ? getCompleteBundleVariants(variants) : variants, `variant=${varianteDuLien ?? ''}`) ??
      (isBundle
        ? pickInitialBundleVariant(variants)
        : carteCadeau
          ? pickDefaultVariant(variants)
          : pickOpeningVariant(variants, images[0]?.url)) ?? variants[0]
  )
  const [selectedVariant, setSelectedVariant] = useState<ShopifyProductVariant>(openingVariant)
  // Galerie : image de la variante d'ouverture quand ce n'est plus la première
  // variante. C'est aussi l'image préchargée (LCP), cf. ProductGalleryV2.
  const [openingImageIndex] = useState(() =>
    choix ? photoVariante(openingVariant).index : initialImageIndex(images, variants, openingVariant)
  )
  const [selectedImageIndex, setSelectedImageIndex] = useState(openingImageIndex)
  // Format survolé à la souris : sa photo, sans changer le choix.
  const [survol, setSurvol] = useState<ShopifyProductVariant | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState(false)
  const [isStickyVisible, setIsStickyVisible] = useState(false)
  // isCartOpen : la barre d'achat collante doit DISPARAITRE quand le tiroir
  // panier est ouvert. Sinon elle depasse sous le pied du panier et on voit
  // deux boutons verts empiles, dont un « Ajouter au panier » alors qu'on est
  // deja dans le panier (defaut constate sur la prod, anterieur a la refonte).
  const { addItem, isOpen: isCartOpen } = useCart()

  // Mode bundle : on derive les details des composants depuis la variante
  // ACTUELLEMENT selectionnee. Quand BundleSelectorsV2 change la variante,
  // ce useMemo recompute → BundleGalleryV2 re-render avec les bonnes
  // images (image variant-specific en priorite, sinon featuredImage produit).
  const bundleDetails = useMemo(() => {
    if (!isBundle) return []
    return getBundleComponentDetailsFromVariant(selectedVariant)
  }, [isBundle, selectedVariant])
  const isBundleMode = bundleDetails.length > 0

  // Sélection d'une variante et de sa photo.
  const applyVariant = useCallback(
    (v: ShopifyProductVariant) => {
      setSelectedVariant(v)
      const { index } = photoVariante(v)
      if (index >= 0) setSelectedImageIndex(index)
    },
    [photoVariante]
  )
  const varianteDe = (gid: string) => variants.find((v) => v.id === gid) ?? null
  const choisir = (gid: string) => {
    const v = varianteDe(gid)
    if (v) applyVariant(v)
  }

  // Lien avec ?variant=<ID> (pubs dynamiques Meta, canal Facebook & Instagram,
  // redirection de la boutique myshopify) : la fiche s'ouvre sur CETTE
  // variante, même épuisée. Le serveur l'a déjà fait sur la route /v/ ; relu ici
  // en secours (adresse servie sans le rewrite). Ensuite seulement, la variante vue
  // part à GA (view_item) et Meta (ViewContent) : un seul envoi par fiche.
  const [viewedVariant, setViewedVariant] = useState<ShopifyProductVariant | null>(null)
  const openingResolved = useRef(false)
  useEffect(() => {
    if (openingResolved.current) return
    openingResolved.current = true
    const pool = isBundle ? getCompleteBundleVariants(variants) : variants
    const fromUrl = variantFromSearch(pool, window.location.search)
    if (fromUrl) applyVariant(fromUrl)
    setViewedVariant(fromUrl ?? openingVariant)
  }, [isBundle, variants, applyVariant, openingVariant])

  /**
   * Sens inverse : une vignette qui est la photo d'une variante choisit cette
   * variante (même parfum d'abord, sinon un format en stock). Une photo
   * secondaire, ou déjà celle de la variante choisie, ne change rien.
   */
  const handleImageChange = useCallback(
    (index: number) => {
      setSelectedImageIndex(index)
      const url = images[index]?.url
      if (!url || !choix) return
      const portent = choix.variantes.filter((v) => v[5] >= 0 && choix.photos?.[v[5]] === url)
      const actuelle = choix.variantes.find((v) => gidVariante(v[0]) === selectedVariant.id)
      if (portent.length === 0 || (actuelle && portent.includes(actuelle))) return
      const cible =
        portent.find((v) => v[1] === actuelle?.[1] && v[4] === 1) ?? portent.filter((v) => v[4] === 1).pop() ?? portent[0]
      const variante = variants.find((v) => v.id === gidVariante(cible[0]))
      if (variante) setSelectedVariant(variante)
    },
    [images, variants, choix, selectedVariant.id]
  )

  async function handleAddToCart() {
    if (!selectedVariant.availableForSale) return
    setAdding(true)
    try {
      // UN SEUL appel avec la quantité (addItem la supporte nativement) —
      // la boucle historique faisait N aller-retours Shopify + N toasts.
      // « Ajouté ✓ » UNIQUEMENT si l'ajout a réellement réussi : addItem avale
      // ses erreurs (toast) et renvoie false — avant, le bouton passait au
      // vert même quand l'appel Shopify échouait (panier vide au checkout).
      const ok = await addItem(selectedVariant.id, quantity)
      if (ok) {
        setAdded(true)
        setTimeout(() => setAdded(false), 2000)
      }
    } finally {
      setAdding(false)
    }
  }

  // MOBILE FIRST : la barre collante apparait des que le bouton principal
  // n'est PAS a l'ecran — donc immediatement sur mobile, ou la galerie et les
  // vignettes repoussaient prix et « Ajouter au panier » a ~1 200 px du haut.
  // (L'ancien seuil `scrollY > 800` la cachait precisement quand elle servait.)
  const mainCtaRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const el = mainCtaRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      const handleScroll = () => setIsStickyVisible(window.scrollY > 800)
      window.addEventListener('scroll', handleScroll, { passive: true })
      return () => window.removeEventListener('scroll', handleScroll)
    }
    // Premier écran du téléphone (28/11/2026) : le bouton principal y est
    // souvent tout en bas. La barre reste affichée tant qu'il n'est pas visible
    // à 90 % (avant : un liseré de 1 px suffisait à la masquer), et la partie
    // cachée par le bandeau cookies (hauteur publiée dans --bandeau-cookies par
    // CookieBanner) ne compte pas : l'observateur est refait quand elle change.
    const html = document.documentElement
    let io: IntersectionObserver | undefined
    let bandeau = -1
    const observer = () => {
      const h = Math.ceil(parseFloat(getComputedStyle(html).getPropertyValue('--bandeau-cookies')) || 0)
      if (h === bandeau) return
      bandeau = h
      io?.disconnect()
      io = new IntersectionObserver(([entry]) => setIsStickyVisible(entry.intersectionRatio < 0.9), {
        rootMargin: `0px 0px ${-8 - h}px 0px`,
        threshold: [0, 0.9],
      })
      io.observe(el)
    }
    observer()
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(observer)
    mo?.observe(html, { attributes: true, attributeFilter: ['style'] })
    return () => {
      io?.disconnect()
      mo?.disconnect()
    }
  }, [])

  // A11y : la sticky bar cachée n'est que translate-y-full (hors écran mais
  // dans le DOM) — sans inert, son bouton restait tabbable en permanence.
  const stickyBarRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const bar = stickyBarRef.current
    if (!bar) return
    if (isStickyVisible && !isCartOpen) bar.removeAttribute('inert')
    else bar.setAttribute('inert', '')
  }, [isStickyVisible, isCartOpen])

  // Stock boutique PAR VARIANTE, fetché côté client (page en ISR → le rendu
  // serveur est caché, mais ce fetch tourne à chaque visite = temps réel).
  // null = pas encore chargé / échec → bloc stock masqué (storeStock undefined).
  const [variantStock, setVariantStock] = useState<Record<string, number> | null>(null)
  useEffect(() => {
    // Produits composés (packs, coffrets) compris : /api/inventory renvoie pour
    // eux le stock du composant le moins disponible (cf. lib/shopify).
    if (carteCadeau || !productId || !activeStore?.shopifyLocationId) return
    let cancelled = false
    const params = new URLSearchParams({
      productId,
      locationId: activeStore.shopifyLocationId,
    })
    fetch(`/api/inventory?${params}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (cancelled || !j?.variants) return
        const map: Record<string, number> = {}
        for (const v of j.variants as { variantId: string; available: number }[]) {
          map[v.variantId] = v.available
        }
        setVariantStock(map)
      })
      .catch(() => {
        // Best-effort : sans stock, le bloc reste simplement masqué.
      })
    return () => {
      cancelled = true
    }
  }, [carteCadeau, productId, activeStore?.shopifyLocationId])

  // Stock à Coignières : lu en direct, sinon celui de la page (3 min au plus).
  // undefined : inconnu ou non suivi, la fiche ne dit alors rien du stock.
  const enDirect = variantStock?.[selectedVariant.id]
  const quandRetrait = useQuandRetrait()
  const arrivee = useArrivee(true)
  const stockBoutique = variantStock ? enDirect : selectedVariant.quantityAvailable || undefined

  // Disponibilité en ligne de la variante sélectionnée (achat e-commerce).
  const selectedUnavailable = !selectedVariant?.availableForSale
  // S'il reste une seule option en stock, la fiche se vend normalement.
  const termine = arrete && variants.every((v) => !v.availableForSale)
  // Choix rappelé dans la barre fixe (parfum, format, formule d'un pack).
  const choixVariante = libelleVariante(selectedVariant, variants)
  // Épuisé dans ce parfum, mais pas dans un autre ? Pas dans ce format ?
  const parfumActuel = choix?.variantes.find((v) => gidVariante(v[0]) === selectedVariant.id)?.[1]
  const parfumVide = choix?.parfums !== undefined && parfumActuel !== undefined && !parfumEnStock(choix, parfumActuel)
  const hasOtherAvailableVariant = variants.some((v) => v.availableForSale)

  const photo = photoVariante(survol ?? selectedVariant)
  const apercuIndex = survol && photo.index >= 0 ? photo.index : null
  const mention = (apercuIndex ?? selectedImageIndex) === photo.index ? photo.mention : null

  const mesure = mesures[selectedVariant.id]
  const marque = (vendor ?? '').trim()
  const maison = marque === '' || /^bodystart( nutrition)?$/i.test(marque)
  const total = {
    amount: (parseFloat(selectedVariant.price.amount) * (carteCadeau ? 1 : quantity)).toFixed(2),
    currencyCode: selectedVariant.price.currencyCode,
  }
  // Un seul format : écrit, puisqu'il n'y a rien à choisir.
  const formatUnique = carteCadeau || (choix && choix.formats.length > 1) ? null : format

  // Ordinateur : la colonne d'achat suit le défilement. Plus haute que l'écran
  // (beaucoup de parfums, alerte de retour), elle s'arrête sur son bas, sinon
  // la fin resterait hors de portée jusqu'au bout de la page.
  const colonneRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = colonneRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const caler = () => el.style.setProperty('--haut', `${Math.min(92, window.innerHeight - el.offsetHeight - 24)}px`)
    const ro = new ResizeObserver(caler)
    ro.observe(el)
    window.addEventListener('resize', caler)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', caler)
    }
  }, [])

  return (
    <>
      {/* GA4 view_item + Meta ViewContent (chacun no-op sans son consentement) :
          variante vue à l'ouverture, une fois ?variant= appliqué. */}
      {viewedVariant && (
        <TrackViewItem
          itemId={handle}
          itemName={title}
          price={parseFloat(viewedVariant.price.amount)}
          brand={vendor ?? undefined}
          variantId={viewedVariant.id}
          category={productType ?? undefined}
        />
      )}

      <div className="grid grid-cols-1 min-[901px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] min-[901px]:grid-rows-[auto_1fr]">
        {/* ─── Photo ─── */}
        {/* Pastille -X % : remise de la variante AFFICHÉE. Pack : sous 901 px la
            colonne se fond dans la grille (contents), pour que « Dans ce pack »
            passe après la zone d'achat (order). */}
        <div className={cn('min-w-0 min-[901px]:col-start-1 min-[901px]:row-start-1', isBundleMode && 'max-[900px]:contents')}>
          {isBundleMode ? (
            <BundleGalleryV2
              components={bundleDetails}
              title={title}
              discountPct={discountPctOf(selectedVariant)}
              photo={photoCoffret}
              imagePack={imagePack}
              sansFiche={composantsSansFiche}
              libelleComposants={photoCoffret ? 'Dans ce coffret' : undefined}
            />
          ) : (
            <ProductGalleryV2
              images={images}
              title={title}
              alt={altImages}
              discountPct={discountPctOf(selectedVariant)}
              selectedIndex={selectedImageIndex}
              priorityIndex={openingImageIndex}
              onImageChange={handleImageChange}
              apercuIndex={apercuIndex}
              mention={mention}
            />
          )}
        </div>

        {/* ─── Achat ─── */}
        <div className="min-w-0 pb-[30px] pl-[var(--marge-gauche)] pr-[var(--marge-droite)] pt-[clamp(16px,2.2vw,34px)] max-[900px]:order-1 min-[901px]:col-start-2 min-[901px]:row-span-2 min-[901px]:row-start-1 min-[901px]:pb-12 min-[901px]:pl-[clamp(20px,4vw,60px)]">
          <div ref={colonneRef} className="min-[901px]:sticky min-[901px]:top-[var(--haut,92px)] min-[901px]:max-w-[520px]">
            {rayon && <FilArianeV2 rayon={rayon} fin={surTitre ?? (maison || isBundle ? null : { label: marque })} />}

            <h1 className="mt-1 break-words text-[clamp(36px,3.9vw,58px)]">{title}</h1>

            {benefits.length > 0 && <p className="mt-2.5 text-[15px] text-ink-mute">{benefits.join(', ')}</p>}

            {/* Prix */}
            <p className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 tabular-nums">
              <span className="text-[25px] font-[650] leading-tight">{formatPrice(selectedVariant.price)}</span>
              {selectedVariant.compareAtPrice && discountPctOf(selectedVariant) !== null && (
                <s className="text-[16px] text-ink-mute">{formatPrice(selectedVariant.compareAtPrice)}</s>
              )}
              {mesure?.kilo && <span className="text-[15px] text-ink-mute">{mesure.kilo}</span>}
            </p>
            {mesure?.dose && <p className="mt-0.5 text-[15px] text-ink-mute">{mesure.dose}</p>}

            {/* Black Week : cadeau d'un palier (lib/paliers), sous le prix. */}
            {cadeauFiche && (
              <p className="mt-3 flex items-start gap-2.5 text-[15px] font-semibold leading-snug">
                <span aria-hidden="true" className="mt-[5px] h-2.5 w-2.5 shrink-0 rotate-45 bg-[#F2C200] ring-1 ring-ink/25" />
                {mentionCadeauFiche(cadeauFiche, selectedVariant.id)}
              </p>
            )}

            {/* Points forts : les 3 premiers éléments de liste de la description
                Shopify (lib/points-forts). Aucun texte écrit ici. */}
            {pointsForts.length > 0 && (
              <ul data-points-forts="" className="mt-4 space-y-1.5">
                {pointsForts.map((point) => (
                  <li key={point} className="flex items-center gap-2 text-[15px] leading-snug">
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 truncate">{point}</span>
                  </li>
                ))}
              </ul>
            )}

            {/* Pack : la galerie dépend des composants, pas de la variante. */}
            {isBundleMode ? (
              <BundleSelectorsV2 variants={variants} selectedVariant={selectedVariant} onVariantChange={setSelectedVariant} />
            ) : choix ? (
              <ChoixVariante
                choix={choix}
                varianteId={selectedVariant.id}
                libelleFormat={carteCadeau ? 'Montant' : undefined}
                sansPrix={carteCadeau}
                auKilo={(gid) => mesures?.[gid]?.kilo}
                onVariante={choisir}
                onSurvol={(gid) => setSurvol(gid ? varianteDe(gid) : null)}
              />
            ) : (
              <ChoixOptions variantes={variants} selection={selectedVariant} onVariante={choisir} />
            )}
            {formatUnique && (
              <p className="mt-6 text-[15px] leading-tight">
                Format <strong className="font-[650]">{formatPoids(formatUnique)}</strong>
              </p>
            )}

            {/* Épuisé + alerte de retour en stock */}
            {selectedUnavailable && (
              <div className="mt-6 rounded-carte border border-contour p-4">
                <p className="font-[650]">
                  {termine
                    ? 'Ce produit ne sera pas réapprovisionné.'
                    : parfumVide && hasOtherAvailableVariant
                      ? 'Momentanément épuisé dans ce parfum.'
                      : 'Ce produit est momentanément épuisé.'}
                </p>
                {hasOtherAvailableVariant && (
                  <p className="mt-0.5 text-[15px] text-ink-mute">
                    {parfumVide ? 'Les autres parfums sont juste au-dessus.' : 'Une autre option est disponible juste au-dessus.'}
                  </p>
                )}
                {!termine && <StockAlertForm key={selectedVariant.id} variantId={selectedVariant.id} />}
              </div>
            )}

            {/* Quantité + ajout */}
            <div className="mt-6 flex flex-wrap gap-1.5">
              {!carteCadeau && !selectedUnavailable && (
                <div className="flex items-center justify-between max-[480px]:w-full">
                  <span className="text-[15px] min-[481px]:sr-only">Quantité</span>
                  <div className="flex h-[58px] items-center rounded-bouton border border-contour max-[480px]:h-[47px]">
                    <button
                      type="button"
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      className="grid h-full w-11 place-items-center"
                      aria-label="Réduire la quantité"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-7 text-center font-[650] tabular-nums">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity(Math.min(10, quantity + 1))}
                      className="grid h-full w-11 place-items-center"
                      aria-label="Augmenter la quantité"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
              <button
                ref={mainCtaRef}
                type="button"
                onClick={handleAddToCart}
                disabled={selectedUnavailable || adding}
                aria-label={selectedUnavailable ? `${title}, épuisé` : `Ajouter ${title} au panier, ${formatPrice(total)}`}
                className={cn(
                  'flex min-h-[58px] flex-1 items-center justify-between rounded-bouton gap-3 whitespace-nowrap px-5 text-[17px] font-[650] transition-colors max-[480px]:basis-full',
                  selectedUnavailable ? 'cursor-not-allowed bg-[#e4e2dd] text-[#6b6863]' : 'survol-achat bg-achat text-white'
                )}
              >
                <span>{selectedUnavailable ? 'Épuisé' : adding ? 'Ajout…' : added ? 'Ajouté au panier' : 'Ajouter au panier'}</span>
                <span className="tabular-nums">{formatPrice(total)}</span>
              </button>
            </div>

            {/* Carte cadeau : rien à livrer. Aucune promesse de délai (l'envoi de
                l'e-mail dépend d'un réglage Shopify) ni liste de moyens de paiement
                (tous n'acceptent peut-être pas une carte cadeau : non vérifié). */}
            {carteCadeau ? (
              <ul data-carte-cadeau="" className={LISTE}>
                <li>
                  <strong className="font-[650]">Code envoyé par e-mail dès le paiement validé</strong>, à transmettre à qui tu
                  veux.
                </li>
                <li>Utilisable en boutique à Coignières et sur le site.</li>
                <li>Valable {VALIDITE_CARTE}.</li>
                <li>Sans frais de livraison, une carte par commande.</li>
                <li>Paiement sécurisé.</li>
              </ul>
            ) : (
              /* Retrait, livraison, retour : tarifs et seuil de lib/shipping, retour de
                 la politique de remboursement. « En stock » et « immédiat » seulement si
                 Shopify a cette variante à Coignières. */
              <ul className={LISTE}>
                {!selectedUnavailable && (
                  <li>
                    {stockBoutique !== undefined && stockBoutique > 0 ? (
                      <>
                        <strong className="font-[650]">En stock.</strong> Retrait gratuit à Coignières,{' '}
                        {quandRetrait && quandRetrait !== 'immédiat' ? quandRetrait : "immédiat aux heures d'ouverture"}.
                      </>
                    ) : stockBoutique === 0 ? (
                      'Pas de retrait immédiat : ce choix n\u2019est pas en boutique pour le moment.'
                    ) : (
                      'Retrait gratuit à Coignières.'
                    )}
                  </li>
                )}
                <li>
                  Point relais {formatShippingPrice(MONDIAL_RELAY.priceCents)}, domicile{' '}
                  {formatShippingPrice(COLISSIMO.priceCents)}. Offerts {FREE_SHIPPING_LABEL}.
                </li>
                {!selectedUnavailable && (
                  <li>
                    {arrivee
                      ? `Arrivée estimée\u00a0: en relais ${arrivee.relais}, à domicile ${arrivee.domicile}.`
                      : `Arrivée estimée\u00a0: en relais ${MONDIAL_RELAY.delayLabel} après le départ, à domicile ${COLISSIMO.delayLabel}.`}
                  </li>
                )}
                <li>14 jours pour changer d&apos;avis, produit non ouvert.</li>
                {/* Texte figé (composant client), tenu à jour par lib/paiement.test.ts. */}
                <li>Paiement sécurisé (CB, Apple Pay, Google Pay, PayPal, Klarna)</li>
              </ul>
            )}

            {/* Avis réels : ceux du produit (Judge.me) s'il y en a, sinon la note Google de la boutique. */}
            <p className="border-t border-ligne">
              {rating && rating.reviewCount > 0 ? (
                <a href="#avis" className={LIEN_AVIS}>
                  {rating.ratingValue.toLocaleString('fr-FR')}/5, {rating.reviewCount} avis client{rating.reviewCount > 1 ? 's' : ''}
                </a>
              ) : (
                <a href={GOOGLE_LISTING_URL} target="_blank" rel="noopener noreferrer" className={LIEN_AVIS}>
                  La boutique est notée {googleRating.value.toLocaleString('fr-FR')}/5 sur Google, {googleRating.count} avis
                </a>
              )}
            </p>
          </div>
        </div>

        {children && (
          <div className="min-w-0 max-[900px]:order-3 min-[901px]:col-start-1 min-[901px]:row-start-2">{children}</div>
        )}
      </div>

      {/* A11y : confirmation d'ajout annoncée aux lecteurs d'écran (le
          changement de libellé du bouton n'est pas annoncé de façon fiable). */}
      <span className="sr-only" role="status" aria-live="polite">
        {added ? 'Produit ajouté au panier' : ''}
      </span>

      {/* ─── Barre d'achat du téléphone ─── (sur ordinateur, la colonne d'achat suit le défilement) */}
      <div
        ref={stickyBarRef}
        className={cn(
          'barre-achat fixed bottom-[var(--bandeau-cookies,0px)] left-0 right-0 z-50 border-t border-ligne bg-white pb-[max(10px,env(safe-area-inset-bottom))] pl-[var(--marge-gauche)] pr-[var(--marge-droite)] pt-2.5 transition-transform duration-300 min-[901px]:hidden',
          isStickyVisible && !isCartOpen ? 'translate-y-0' : 'translate-y-full'
        )}
      >
        <div className="flex items-center gap-4">
          <p className="min-w-0 flex-1 leading-tight">
            <span className="block text-[17px] font-[650] tabular-nums">{formatPrice(total)}</span>
            {choixVariante && !carteCadeau && (
              <span className="mt-0.5 block truncate text-[14px] text-ink-mute" title={choixVariante}>
                {choixVariante}
              </span>
            )}
          </p>
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={selectedUnavailable || adding}
            className={cn(
              'min-h-[48px] shrink-0 rounded-bouton px-5 text-[16px] font-[650] transition-colors',
              selectedUnavailable ? 'cursor-not-allowed bg-[#e4e2dd] text-[#6b6863]' : 'survol-achat bg-achat text-white'
            )}
          >
            {adding ? 'Ajout…' : added ? 'Ajouté' : selectedUnavailable ? 'Épuisé' : 'Ajouter au panier'}
          </button>
        </div>
      </div>
    </>
  )
}
