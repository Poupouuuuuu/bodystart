'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import Link from 'next/link'
import { ShoppingCart, Check, Minus, Plus, Truck, Store, MapPin, ShieldCheck, RotateCcw, Award, Star, Mail, Gift, CalendarDays } from 'lucide-react'
import { formatPrice, cn } from '@/lib/utils'
import { formatPoids } from '@/lib/typo'
import { GOOGLE_LISTING_URL, GOOGLE_RATING, type GoogleRating } from '@/lib/store-info'
import { COLISSIMO, FREE_SHIPPING_LABEL, MONDIAL_RELAY, formatShippingPrice } from '@/lib/shipping'
import { useCart } from '@/hooks/useCart'
import ProductGalleryV2 from './ProductGalleryV2'
import BundleGalleryV2 from './BundleGalleryV2'
import BundleSelectorsV2 from './BundleSelectorsV2'
import StockAlertForm from './StockAlertForm'
import { getBundleComponentDetailsFromVariant, getCompleteBundleVariants, pickInitialBundleVariant } from '@/lib/shopify/bundle'
import { initialImageIndex, libelleVariante, pickDefaultVariant, variantFromSearch } from '@/lib/product-variant'
import TrackViewItem from '@/components/analytics/TrackViewItem'
import { discountPctOf } from '@/lib/product-price'
import { mentionCadeauFiche, type CadeauFiche } from '@/lib/paliers'
import { VALIDITE_CARTE } from '@/lib/carte-cadeau'
import type { ShopifyImage, ShopifyProductVariant, BodyStartStore } from '@/lib/shopify/types'

interface BuyBoxV2Props {
  images: ShopifyImage[]
  variants: ShopifyProductVariant[]
  title: string
  /** Handle Shopify : identifiant produit pour GA (view_item). */
  handle: string
  /** Type de produit Shopify : catégorie pour Meta (ViewContent). */
  productType?: string | null
  collectionName: string | null
  collectionHandle: string | null
  activeStore?: BodyStartStore
  /**
   * gid du produit — sert au fetch CLIENT du stock boutique par variante
   * (/api/inventory?productId=…&locationId=…). La page est en ISR : le stock
   * C&C reste temps réel car il est chargé au montage, pas au rendu serveur.
   * Le bloc stock n'apparaît qu'une fois la réponse reçue (pas de flash faux).
   */
  productId?: string
  benefits?: string[]
  /**
   * Jusqu'à 3 points forts sous le prix, tirés de la description Shopify par
   * la page (lib/points-forts). Vide : bloc absent.
   */
  pointsForts?: string[]
  /** Format / grammage du produit (ex: "1,5 kg"). Source : metafield Shopify. */
  format?: string | null
  /** Fournisseur Shopify (vendor) du produit, affiche en eyebrow. */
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
  /** Sur-titre imposé par la page (ex. « Coffrets de Noël »), sinon fournisseur ou « Packs ». */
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
   * Carte cadeau Shopify (lib/carte-cadeau) : « Montant » au lieu de « Saveur »,
   * pas de quantité (une par commande), ni livraison, ni retrait, ni retour, ni
   * stock en boutique (il n'est pas suivi : la fiche disait « Indisponible »).
   */
  carteCadeau?: boolean
}

const LOW_STOCK_THRESHOLD = 5

// Pastilles saveur / format : une seule rangée qui défile au doigt sous sm
// (7 saveurs sur 3 rangées repoussaient le bouton d'achat hors du premier
// écran), retour à la ligne à partir de sm. -mx-4 px-4 : la rangée va
// jusqu'au bord de l'écran, comme la bande des vignettes.
const PILLS_ROW =
  '-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0'

// Décomposition du titre de variante Shopify « Saveur / Format ».
// Matching EXACT sur chaque segment — l'ancien `title.includes(flavor)`
// était fragile (« vanille » matchait « vanille-1 », etc.).
const variantFlavor = (v: ShopifyProductVariant) => v.title.split(' / ')[0]?.trim() || v.title
const variantSize = (v: ShopifyProductVariant) => v.title.split(' / ')[1]?.trim() ?? ''
// Affichage seulement (« 2.27kg » → « 2,27 kg », lib/typo) : les titres Shopify
// restent tels quels, le metafield du guide /conseil s'en sert pour les formats.

/**
 * Buy box V2 — galerie gauche + panneau achat droite.
 * Cf. tech-specs/redesign-v2-direction-artistique.md §B.Fiche produit.1
 *      tech-specs/site-rewrite-copy-v1.md §4.1 (abonnement RETIRE)
 *
 * Decisions appliquees :
 * - Pas d'abonnement (achat unique only)
 * - Stock <= 5 → chiffre exact terracotta ; sinon "En stock" sage
 * - Reassurance sous le bouton : livraison 85 € · retrait (immédiat si la variante est en stock à Coignières) · paiement securise
 */
export default function BuyBoxV2({
  images,
  variants,
  title,
  handle,
  productType = null,
  collectionHandle,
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
}: BuyBoxV2Props) {
  // Variante d'ouverture (rendu serveur, donc sans ?variant=) :
  // - bundle : une variante COMPLÈTE (composants tous présents), pour ne pas
  //   afficher un prix / une galerie issus d'une combinaison cassée (ex Sub
  //   Zero chocolate-muffin 810g qui n'existe pas) ;
  // - sinon la première variante DISPONIBLE (lib/product-variant). La page
  //   applique la même règle au JSON-LD.
  // ?variant= est appliqué après l'hydratation (effet plus bas).
  const [openingVariant] = useState<ShopifyProductVariant>(() =>
    isBundle ? pickInitialBundleVariant(variants) : pickDefaultVariant(variants) ?? variants[0]
  )
  const [selectedVariant, setSelectedVariant] = useState<ShopifyProductVariant>(openingVariant)
  // Galerie : image de la variante d'ouverture quand ce n'est plus la première
  // variante. C'est aussi l'image préchargée (LCP), cf. ProductGalleryV2.
  const [openingImageIndex] = useState(() => initialImageIndex(images, variants, openingVariant))
  const [selectedImageIndex, setSelectedImageIndex] = useState(openingImageIndex)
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

  // Saveurs / formats
  const flavors = Array.from(new Set(variants.map(variantFlavor)))
  const defaultSizes = Array.from(
    new Set(variants.map(variantSize).filter(Boolean))
  )
  const [selectedFlavor, setSelectedFlavor] = useState<string>(
    variantFlavor(selectedVariant) || flavors[0]
  )
  const [selectedSize, setSelectedSize] = useState<string>(
    variantSize(selectedVariant) || defaultSizes[0] || ''
  )

  // Sélection complète d'une variante : pastilles + image dédiée de la galerie.
  const applyVariant = useCallback(
    (v: ShopifyProductVariant) => {
      setSelectedVariant(v)
      setSelectedFlavor(variantFlavor(v))
      setSelectedSize(variantSize(v))
      // Sync image galerie si la variante a une image dediee
      if (v.image?.url) {
        const matchIndex = images.findIndex((img) => img.url === v.image?.url)
        if (matchIndex >= 0) setSelectedImageIndex(matchIndex)
      }
    },
    [images]
  )

  const handleOptionChange = (flavor: string, size: string) => {
    // ⚠️ Ne JAMAIS mettre à jour les pastilles avant d'avoir résolu la
    // variante : l'ancien code posait selectedFlavor/Size d'abord — si la
    // combinaison saveur × format n'existait pas (ex. Vanilla Ice Cream
    // seulement en 6.8kg alors qu'on est sur 2.27kg), la pastille s'affichait
    // sélectionnée mais prix + « Ajouter au panier » restaient sur l'ANCIENNE
    // saveur → mauvaise saveur commandée.
    let found = size ? variants.find((v) => variantFlavor(v) === flavor && variantSize(v) === size) : undefined
    if (!found) {
      // Combinaison inexistante : on bascule sur un format EXISTANT de la
      // saveur demandée (achetable de préférence) — comportement standard.
      const flavorVariants = variants.filter((v) => variantFlavor(v) === flavor)
      found = flavorVariants.find((v) => v.availableForSale) ?? flavorVariants[0]
    }
    if (!found) return // saveur inconnue → on ne touche à rien (zéro désync)
    applyVariant(found)
  }

  // Lien avec ?variant=<ID> (pubs dynamiques Meta, canal Facebook & Instagram,
  // redirection de la boutique myshopify) : la fiche s'ouvre sur CETTE
  // variante, même épuisée. Lu après l'hydratation pour garder la page en ISR
  // (pas de searchParams côté serveur). Ensuite seulement, la variante vue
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
   * Sens inverse galerie → selecteur de saveur (synchro bidirectionnelle).
   *
   * Quand on clique une vignette, on remonte cette image au mapping
   * variant.image.url existant (deja utilise pour le sens forward
   * saveur → image). Si elle correspond au featured media d'une variante,
   * on bascule aussi la selection de saveur/format pour que le pill
   * actif suive l'image affichee.
   *
   * Cas image secondaire (produit avec plus d'images que de variantes) :
   * matchingVariant est undefined, on update juste l'index image sans
   * toucher a la variante selectionnee. Pas de desselection, pas de reset.
   */
  const handleImageChange = useCallback(
    (index: number) => {
      setSelectedImageIndex(index)

      const clickedImage = images[index]
      if (!clickedImage) return

      const matchingVariant = variants.find((v) => v.image?.url === clickedImage.url)
      if (!matchingVariant) return // image secondaire non rattachee a une variante
      if (matchingVariant.id === selectedVariant.id) return // deja selectionnee

      setSelectedVariant(matchingVariant)
      const parts = matchingVariant.title.split(' / ').map((s) => s.trim())
      const flavor = parts[0]
      const size = parts[1] ?? ''
      if (flavor) setSelectedFlavor(flavor)
      setSelectedSize(size)
    },
    [images, variants, selectedVariant.id]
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

  const storeStock = activeStore ? variantStock?.[selectedVariant.id] : undefined
  const showExactStock = storeStock !== undefined && storeStock > 0 && storeStock <= LOW_STOCK_THRESHOLD

  // Disponibilité en ligne de la variante sélectionnée (achat e-commerce).
  const selectedUnavailable = !selectedVariant?.availableForSale
  // Choix rappelé dans la barre fixe (saveur, format, formule d'un pack).
  const choixVariante = libelleVariante(selectedVariant, variants)
  // Une autre variante (saveur/format) est-elle dispo ? → on invite à la choisir.
  const hasOtherAvailableVariant = variants.some((v) => v.availableForSale)

  // Eyebrow (sus-titre) : fournisseur du produit. "Packs" pour un bundle.
  // Fallback "BodyStart Nutrition" si le vendor est vide ou generique.
  const vendorClean = (vendor ?? '').trim()
  const isGenericVendor =
    vendorClean === '' || ['bodystart', 'bodystart nutrition'].includes(vendorClean.toLowerCase())
  const eyebrowLabel =
    surTitre?.label ?? (isBundle ? 'Packs' : isGenericVendor ? 'BodyStart Nutrition' : vendorClean)
  const eyebrowHref =
    surTitre?.href ??
    (isBundle ? '/packs' : collectionHandle ? `/products?cat=${collectionHandle}` : '/products')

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
      {/* Premier écran du téléphone (28/11/2026) : photo réduite, nom, prix,
          points forts, choix et bouton d'achat visibles sans défiler sur
          390×844. Écarts resserrés sous sm ; à partir de lg, mise en page
          d'ordinateur inchangée (galerie collante à gauche). */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-4 sm:gap-10 lg:gap-14 items-start">
        {/* ─── Galerie ─── */}
        {/* Pastille -X % : remise de la variante AFFICHÉE (compareAtPrice > price
            sur cette variante), pas celle de la variante d'ouverture. */}
        {/* Pack : sous lg, la colonne galerie se fond dans la grille
            (max-lg:contents) pour que la liste « Dans ce pack » passe après
            la zone d'achat (order) au lieu de repousser le bouton. */}
        <div className={cn(isBundleMode && 'max-lg:contents', 'lg:sticky lg:top-24')}>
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
            />
          )}
        </div>

        {/* ─── Panneau achat ─── */}
        <div className="max-lg:order-1">
          {/* Fournisseur (vendor) — "Packs" pour un bundle */}
          <Link
            href={eyebrowHref}
            // Zone tactile de 44 px qui déborde sur les marges (-mt, -mb sous sm) :
            // le libellé ne fait que 11 px de haut.
            className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute -mt-3.5 max-sm:-mb-1.5 inline-flex min-h-[44px] items-center hover:text-spruce transition-colors"
          >
            {eyebrowLabel}
          </Link>

          {/* Titre */}
          <h1 className="font-display text-[28px] md:text-[36px] lg:text-[40px] font-extrabold text-spruce leading-[1.1] tracking-tight mb-1 sm:mb-2">
            {title}
          </h1>

          {/* Format / grammage (metafield Shopify) */}
          {format && (
            <p className="text-[14px] text-ink-mute font-medium mb-2 sm:mb-5">{formatPoids(format)}</p>
          )}
          {!format && <div className="mb-2 sm:mb-5" />}

          {/* Pastilles benefices (sage + spruce) */}
          {benefits.length > 0 && (
            <ul className="flex flex-wrap gap-2 mb-4 sm:mb-6">
              {benefits.map((b) => (
                <li
                  key={b}
                  className="inline-flex items-center bg-sage text-spruce text-[12px] font-semibold px-3 py-1.5 rounded-full"
                >
                  {b}
                </li>
              ))}
            </ul>
          )}

          {/* Prix */}
          <div className={cn('flex items-baseline gap-3', cadeauFiche || pointsForts.length > 0 ? 'mb-3' : 'mb-3 sm:mb-7')}>
            <span className="font-display text-[32px] md:text-[36px] font-extrabold text-spruce leading-none">
              {formatPrice(selectedVariant.price)}
            </span>
            {selectedVariant.compareAtPrice && discountPctOf(selectedVariant) !== null && (
              <span className="text-[16px] text-ink-mute line-through font-medium">
                {formatPrice(selectedVariant.compareAtPrice)}
              </span>
            )}
          </div>
          {/* Black Week : cadeau d'un palier (lib/paliers), sous le prix. */}
          {cadeauFiche && (
            <p className={cn('flex items-start gap-2.5 text-[14px] font-semibold leading-snug text-ink', pointsForts.length > 0 ? 'mb-3' : 'mb-4 sm:mb-7')}>
              <span aria-hidden="true" className="mt-[5px] h-2.5 w-2.5 shrink-0 rotate-45 bg-[#F2C200] ring-1 ring-ink/25" />
              {mentionCadeauFiche(cadeauFiche, selectedVariant.id)}
            </p>
          )}

          {/* Points forts : les 3 premiers éléments de liste de la description
              Shopify (lib/points-forts), une ligne chacun. Aucun texte écrit ici. */}
          {pointsForts.length > 0 && (
            <ul data-points-forts="" className="mb-4 space-y-1.5 sm:mb-7">
              {pointsForts.map((point) => (
                <li key={point} className="flex items-center gap-2 text-[14px] leading-snug text-ink">
                  <Check className="h-4 w-4 shrink-0 text-fresh" aria-hidden="true" />
                  <span className="min-w-0 truncate">{point}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Selecteurs : BundleSelectorsV2 si bundle, sinon saveur/format produit normal */}
          {isBundleMode ? (
            <BundleSelectorsV2
              variants={variants}
              selectedVariant={selectedVariant}
              onVariantChange={(v) => {
                setSelectedVariant(v)
                // Pour un bundle on ne resync pas la galerie (BundleGalleryV2
                // ne depend pas du variant courant), donc on s'arrete la.
              }}
            />
          ) : (
            <>
              {/* Selecteur saveur (produit non-bundle) */}
              {variants.length > 1 && flavors.length > 1 && (
                <div className="mb-3 sm:mb-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute mb-1.5 sm:mb-2.5">
                    {carteCadeau ? 'Montant' : 'Saveur'}
                    {/* Sous sm, les pastilles défilent : la saveur choisie peut être hors champ. */}
                    <span className="sm:hidden normal-case tracking-normal font-medium text-ink"> · {formatPoids(selectedFlavor)}</span>
                  </p>
                  <div className={PILLS_ROW}>
                    {flavors.map((flavor) => {
                      const isAvailable = variants.some(
                        (v) => variantFlavor(v) === flavor && v.availableForSale
                      )
                      return (
                        <button
                          key={flavor}
                          onClick={() => handleOptionChange(flavor, selectedSize)}
                          disabled={!isAvailable}
                          aria-pressed={selectedFlavor === flavor}
                          className={cn(
                            'inline-flex shrink-0 whitespace-nowrap min-h-[44px] md:min-h-0 items-center px-4 py-2 rounded-full border text-[13px] font-semibold transition-colors',
                            selectedFlavor === flavor
                              ? 'border-spruce bg-spruce text-white'
                              : 'border-spruce/20 text-spruce hover:border-spruce/40',
                            !isAvailable && 'opacity-40 cursor-not-allowed line-through'
                          )}
                        >
                          {formatPoids(flavor)}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Selecteur format (produit non-bundle) */}
              {variants.length > 1 && defaultSizes.length > 1 && (
                <div className="mb-3 sm:mb-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute mb-1.5 sm:mb-2.5">
                    Format
                  </p>
                  <div className={PILLS_ROW}>
                    {defaultSizes.map((size) => {
                      // Grisé si la combinaison n'EXISTE pas pour la saveur
                      // courante ou n'est pas achetable (matching exact).
                      const isAvailable = variants.some(
                        (v) =>
                          variantFlavor(v) === selectedFlavor &&
                          variantSize(v) === size &&
                          v.availableForSale
                      )
                      return (
                        <button
                          key={size}
                          onClick={() => handleOptionChange(selectedFlavor, size)}
                          disabled={!isAvailable}
                          aria-pressed={selectedSize === size}
                          className={cn(
                            'inline-flex shrink-0 whitespace-nowrap min-h-[44px] md:min-h-0 items-center px-4 py-2 rounded-full border text-[13px] font-semibold transition-colors',
                            selectedSize === size
                              ? 'border-spruce bg-spruce text-white'
                              : 'border-spruce/20 text-spruce hover:border-spruce/40',
                            !isAvailable && 'opacity-40 cursor-not-allowed line-through'
                          )}
                        >
                          {formatPoids(size)}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Bandeau épuisé (au-dessus du bouton d'achat) + alerte retour en stock */}
          {selectedUnavailable && (
            <div className="mt-4 sm:mt-7 rounded-2xl border border-spruce/15 bg-sage/50 px-5 py-4">
              <p className="text-[14px] font-semibold text-spruce">
                Ce produit est momentanément épuisé, il revient bientôt.
              </p>
              {hasOtherAvailableVariant && (
                <p className="text-[13px] text-ink-mute mt-1">
                  Une autre option est disponible. Choisis-la ci-dessus.
                </p>
              )}
              <StockAlertForm key={selectedVariant.id} variantId={selectedVariant.id} />
            </div>
          )}

          {/* Quantite + Ajouter au panier */}
          <div className={cn('flex items-stretch gap-3', selectedUnavailable ? 'mt-4' : 'mt-1 sm:mt-7')}>
            {!carteCadeau && (
            <div className="inline-flex items-center border border-spruce/20 rounded-full overflow-hidden h-[56px] bg-white">
              <button
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                className="w-11 h-full flex items-center justify-center text-spruce hover:bg-spruce/5 transition-colors"
                aria-label="Réduire la quantité"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-9 text-center font-semibold text-spruce text-[16px]">{quantity}</span>
              <button
                onClick={() => setQuantity(Math.min(10, quantity + 1))}
                className="w-11 h-full flex items-center justify-center text-spruce hover:bg-spruce/5 transition-colors"
                aria-label="Augmenter la quantité"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            )}

            <button
              ref={mainCtaRef}
              onClick={handleAddToCart}
              disabled={!selectedVariant?.availableForSale || adding}
              aria-label={`Ajouter ${title} au panier`}
              className={cn(
                // Le CTA le plus important du site : ombre teintée + retour
                // physique au clic, comme les CTA du hero.
                'flex h-[56px] flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-white transition-all duration-200 ease-out-expo',
                selectedVariant?.availableForSale && !adding
                  ? 'bg-achat shadow-card hover:bg-achat-deep hover:shadow-lift active:scale-[0.985]'
                  : 'cursor-not-allowed bg-ink-mute/40'
              )}
            >
              {adding ? (
                <svg className="w-5 h-5 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                  />
                </svg>
              ) : added ? (
                <>
                  <Check className="w-5 h-5" />
                  Ajouté au panier
                </>
              ) : selectedVariant?.availableForSale ? (
                <>
                  <ShoppingCart className="w-5 h-5" />
                  Ajouter au panier
                </>
              ) : (
                'Épuisé'
              )}
            </button>
          </div>

          {/* Carte cadeau : rien à livrer. Aucune promesse de délai (l'envoi de
              l'e-mail dépend d'un réglage Shopify) ni liste de moyens de paiement
              (tous n'acceptent peut-être pas une carte cadeau : non vérifié). */}
          {carteCadeau && (
            <ul data-carte-cadeau="" className="saison-reassurance mt-5 space-y-2 text-[13px] text-ink sm:mt-6 sm:space-y-2.5">
              <li className="flex items-start gap-2.5">
                <Mail className="mt-px h-4 w-4 flex-shrink-0 text-spruce" />
                <span>
                  <span className="font-semibold">Code reçu par e-mail</span>, à transmettre à qui tu veux
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Store className="mt-px h-4 w-4 flex-shrink-0 text-spruce" />
                <span>Utilisable en boutique à Coignières et sur le site</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CalendarDays className="mt-px h-4 w-4 flex-shrink-0 text-spruce" />
                <span>Valable {VALIDITE_CARTE}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Gift className="mt-px h-4 w-4 flex-shrink-0 text-spruce" />
                <span>Sans frais de livraison, une carte par commande</span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="mt-px h-4 w-4 flex-shrink-0 text-spruce" />
                <span>Paiement sécurisé</span>
              </li>
            </ul>
          )}

          {/* Retrait et livraison (28/11/2026), juste sous le bouton : tarifs et
              seuil de lib/shipping, rien en dur. « Immédiat » seulement si la
              variante est en stock à Coignières (stock lu en direct), sinon la
              promesse serait fausse. */}
          {!carteCadeau && (
          <ul className="saison-reassurance mt-5 space-y-2 text-[13px] text-ink sm:mt-6 sm:space-y-2.5">
            <li className="flex items-start gap-2.5">
              <Store className="mt-px h-4 w-4 flex-shrink-0 text-spruce" />
              <span>
                <span className="font-semibold">Retrait gratuit à Coignières</span>
                {storeStock !== undefined && storeStock > 0 ? ', immédiat aux heures d\u2019ouverture' : ''}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <MapPin className="mt-px h-4 w-4 flex-shrink-0 text-spruce" />
              <span>
                Point relais {formatShippingPrice(MONDIAL_RELAY.priceCents)} · Colissimo{' '}
                {formatShippingPrice(COLISSIMO.priceCents)}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Truck className="mt-px h-4 w-4 flex-shrink-0 text-spruce" />
              <span>
                Livraison offerte <span className="font-semibold">{FREE_SHIPPING_LABEL}</span>
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <RotateCcw className="mt-px h-4 w-4 flex-shrink-0 text-spruce" />
              <span>Retour sous 14 jours</span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-px h-4 w-4 flex-shrink-0 text-spruce" />
              <span>Paiement sécurisé (CB, Apple Pay, Google Pay, PayPal, Klarna)</span>
            </li>
          </ul>
          )}

          {/* Stock (DA §B.Fiche produit.1 : decision Adam) */}
          {/* Produits composés (packs, coffrets) : stock du composant le moins
              disponible pour la variante choisie, calculé par Shopify
              (cf. getProductInventoryByLocation). Avant le 15/10/2026, bloc
              masqué : le parent n'a pas de quantité propre à l'emplacement. */}
          {/* L'ESPACE est réservé dès le 1er rendu (min-h + placeholder) : le
              stock arrive par fetch client ~1s après — avant, le bloc
              s'insérait d'un coup et décalait toute la page sous le doigt (CLS). */}
          {!carteCadeau && productId && activeStore?.shopifyLocationId && (
            <div className="mt-5 pt-4 sm:mt-6 sm:pt-5 border-t border-spruce/10 min-h-[42px]">
              {variantStock === null ? (
                <div className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-mute/50">
                  <span className="w-2 h-2 bg-spruce/15 rounded-full" />
                  Disponibilité en boutique…
                </div>
              ) : storeStock === undefined ? null : storeStock === 0 ? (
                <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-terracotta">
                  <span className="w-2 h-2 bg-terracotta rounded-full" />
                  Indisponible en boutique
                </div>
              ) : showExactStock ? (
                <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-terracotta">
                  <span className="w-2 h-2 bg-terracotta rounded-full" />
                  Plus que {storeStock} en stock à Coignières
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-spruce">
                  <span className="w-2 h-2 bg-fresh rounded-full" />
                  En stock à Coignières
                </div>
              )}
            </div>
          )}

          {/* Réassurance confiance : le vrai différenciant BodyStart (boutique
              physique depuis 13 ans, « on consomme ce qu'on vend », conseil)
              posé AU POINT DE DÉCISION. Sur un site de compléments, la confiance
              est le 1er frein à l'achat — cet atout était sous-exploité ici. */}
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-sage/50 px-4 py-3">
            <Award className="w-4 h-4 text-fresh flex-shrink-0 mt-0.5" />
            <div className="text-[12.5px] text-spruce leading-[1.5]">
              <p>
                <span className="font-semibold">Une vraie boutique à Coignières depuis 13 ans.</span>{' '}
                On ne vend que ce qu&apos;on consomme, et on te conseille comme au comptoir.
              </p>
              {/* Avis PRODUIT (app d'avis) si disponibles, sinon note Google de la
                  boutique (métachamps Shopify, cf. lib/shopify/google-rating). */}
              {rating && rating.reviewCount > 0 ? (
                <a
                  href="#avis"
                  className="-mt-1.5 -mb-3 inline-flex min-h-[44px] items-center gap-1.5 font-semibold underline underline-offset-2 hover:text-fresh-deep transition-colors"
                >
                  <Star className="w-3.5 h-3.5 text-mustard fill-current" aria-hidden="true" />
                  {rating.ratingValue.toLocaleString('fr-FR')}/5 · {rating.reviewCount} avis client{rating.reviewCount > 1 ? 's' : ''}
                </a>
              ) : (
              <a
                href={GOOGLE_LISTING_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="-mt-1.5 -mb-3 inline-flex min-h-[44px] items-center gap-1.5 font-semibold underline underline-offset-2 hover:text-fresh-deep transition-colors"
              >
                <Star className="w-3.5 h-3.5 text-mustard fill-current" aria-hidden="true" />
                {googleRating.value.toLocaleString('fr-FR')}/5 sur Google · {googleRating.count} avis
              </a>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* A11y : confirmation d'ajout annoncée aux lecteurs d'écran (le
          changement de libellé du bouton n'est pas annoncé de façon fiable). */}
      <span className="sr-only" role="status" aria-live="polite">
        {added ? 'Produit ajouté au panier' : ''}
      </span>

      {/* ─── Sticky buy bar ─── */}
      <div
        ref={stickyBarRef}
        className={cn(
          'fixed bottom-[var(--bandeau-cookies,0px)] left-0 right-0 bg-white/95 backdrop-blur-md border-t border-spruce/10 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] px-4 md:px-6 z-50 transition-transform duration-300 shadow-[0_-4px_20px_rgb(var(--color-ombre)/0.06)]',
          isStickyVisible && !isCartOpen ? 'translate-y-0' : 'translate-y-full'
        )}
      >
        <div className="container flex items-center gap-3 md:gap-4">
          {/* Choix + prix (28/11/2026). Mobile : la formule ou variante choisie
              sur une ligne tronquée, le prix dessous. Ordinateur : titre et
              choix à gauche, prix à droite. min-w-0 : sans lui, un long nom
              de saveur pousserait le bouton hors de l'écran au lieu d'être
              coupé par « … ». */}
          <div className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:gap-4">
            <div className="min-w-0 md:flex-1">
              <p className="hidden truncate text-[14px] font-semibold text-ink md:block">{title}</p>
              {choixVariante && !carteCadeau && (
                <p className="truncate text-[12px] leading-[1.3] text-ink-mute" title={choixVariante}>
                  {choixVariante}
                </p>
              )}
            </div>
            {/* Prix visible aussi sur mobile : la barre y est le seul endroit ou
                prix et CTA sont ensemble au premier ecran. */}
            <span className="block whitespace-nowrap font-display text-[20px] font-extrabold leading-tight text-spruce tabular-nums md:text-[18px]">
              {formatPrice(selectedVariant.price)}
            </span>
          </div>
          <button
            onClick={handleAddToCart}
            disabled={!selectedVariant?.availableForSale || adding}
            className={cn(
              'shrink-0 h-12 md:h-11 px-6 md:px-7 rounded-full text-white font-semibold text-[15px] md:text-[14px] flex items-center justify-center gap-2 transition-colors',
              selectedVariant?.availableForSale && !adding
                ? 'bg-achat hover:bg-achat-deep'
                : 'bg-ink-mute/40 cursor-not-allowed'
            )}
          >
            {adding ? 'Ajout…' : added ? 'Ajouté ✓' : selectedUnavailable ? 'Épuisé' : 'Ajouter au panier'}
          </button>
        </div>
      </div>
    </>
  )
}
