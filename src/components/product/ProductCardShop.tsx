'use client'

/**
 * Carte produit, la même sur tout le site (catalogue, catégories, collections,
 * recherche, accueil). Style 2027 validé par l'utilisateur le 22/12/2026 :
 * photo sur fond gris, pastilles de parfum, prix de chaque format en stock.
 *
 * Achat sur la carte : au survol (souris) ou après un appui sur « + » (doigt,
 * clavier), un volet blanc monte sur la photo avec les formats ; un clic sur un
 * format l'ajoute au panier. Parfum, photo, prix et stock : lib/choix-carte.
 *
 * Ce qui ne s'achète pas ici mène à la fiche : épuisé (alerte de retour), carte
 * cadeau (montant), pack ou coffret à plusieurs variantes (composition). Un
 * produit sans choix lisible garde la feuille d'ajout rapide.
 *
 * Le vert est réservé à l'achat : « + », format survolé, bouton d'ajout.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import Image from '@/components/ui/Image'
import { cn, formatPrice } from '@/lib/utils'
import { useCart } from '@/hooks/useCart'
import type { ShopifyProduct } from '@/lib/shopify/types'
import { cardPriceOf, discountPctOf, type Money } from '@/lib/product-price'
import { altImage, altProduit } from '@/lib/alt-produit'
import { stockBasCarte } from '@/lib/carte-produit'
import {
  formatsVusDe,
  parfumDeVariante,
  parfumEnStock,
  photoDe,
  prixAffiches,
  varianteMontree,
  type FormatCarte,
} from '@/lib/choix-carte'
import { fondParfum } from '@/lib/couleurs-parfums'
import { estCarteCadeau } from '@/lib/carte-cadeau'
import { chargerProduitAjout } from '@/components/product/ajout-rapide/donnees'

// Chargée au premier appui : rien dans le JS initial.
const FeuilleAjoutRapide = dynamic(() => import('@/components/product/ajout-rapide/FeuilleAjoutRapide'), {
  ssr: false,
})

// ─── Badges (tags Shopify) ───

const SANTE_TAGS = new Set(['sante', 'santé', 'omega', 'omega-3', 'magnesium', 'vitamine', 'collagene', 'collagene-marin', 'immunite'])

export function isSanteProduct(p: ShopifyProduct): boolean {
  return (p.tags ?? []).some((t) => SANTE_TAGS.has(t.toLowerCase()))
}

export function isBestSeller(p: ShopifyProduct): boolean {
  return (p.tags ?? []).some((t) => {
    const tag = t.toLowerCase()
    return tag === 'best-seller' || tag === 'bestseller' || tag === 'best_seller'
  })
}

/** Pack ou coffret (variante à composants) : composé sur sa fiche, jamais dans la feuille. */
function estCompose(p: ShopifyProduct): boolean {
  if ((p.productType ?? '').trim().toLowerCase() === 'pack') return true
  if ((p.tags ?? []).some((t) => ['pack', 'coffret-noel'].includes(t.toLowerCase()))) return true
  return p.variants.nodes.some((v) => v.requiresComponents)
}

export interface ProductCardShopProps {
  product: ShopifyProduct
  /** Stock boutique (badge « Plus que X ») : /products et /products/page/N. */
  stockAtStore?: number
  /**
   * Variante imposée (numéro) par la recherche « whey vanille » ou par un filtre
   * de parfum : la carte prend son parfum, sa photo et ses prix, et la fiche
   * s'ouvre dessus. Si elle change, le choix fait à la main est oublié.
   */
  varianteId?: string | null
  /** Parfum ou format trouvé par la recherche, pour un produit sans choix sur la carte. */
  parfum?: string | null
  /**
   * Première rangée d'une grille en haut de page (/products, recherche) :
   * l'image du produit est l'élément LCP sur mobile, elle part en priorité
   * (priority + fetchPriority high).
   */
  prioritaire?: boolean
  /**
   * Pastille d'offre passée par la page (« Offerte dès 100 € », accueil),
   * prioritaire sur les autres. Sans elle, celle calculée côté serveur pour
   * /products et les catégories (product.carte.offre, lib/offres-cartes).
   */
  pastilleOffre?: string
}

/** Pastilles visibles avant « +N » : 4 sur téléphone, 6 au-delà. */
const PASTILLES_MOBILE = 4
const PASTILLES = 6

export function ProductCardShop({
  product,
  stockAtStore,
  varianteId,
  parfum: parfumTrouve,
  prioritaire = false,
  pastilleOffre,
}: ProductCardShopProps) {
  const variantes = product.variants.nodes
  const variant = variantes[0]
  // Épuisé : aucune variante vendable, ou toutes à 0 en précommande (carte.epuise).
  const soldOut = product.availableForSale === false || !!product.carte?.epuise
  const { addItem } = useCart()
  // variants(first: 2) : deux nœuds = plusieurs parfums ou formats.
  const plusieurs = variantes.length > 1
  const carteCadeau = estCarteCadeau(product)
  const compose = plusieurs && estCompose(product)
  const versLaFiche = soldOut || carteCadeau || compose || (!plusieurs && !variant?.availableForSale)
  const choix = carteCadeau || compose ? null : (product.carte?.choix ?? null)

  // ─── Parfum affiché ───
  const impose = varianteId ?? null
  const [choisi, setChoisi] = useState<{ impose: string | null; parfum: number } | null>(null)
  const parfumImpose = choix ? parfumDeVariante(choix, impose) : null
  const aLaMain = choisi && choisi.impose === impose ? choisi.parfum : null
  const parfum = aLaMain ?? parfumImpose ?? 0
  // La variante imposée reste montrée tant que le client n'a pas changé de parfum.
  const montree = choix ? (aLaMain === null && parfumImpose !== null ? impose : varianteMontree(choix, parfum)) : null
  const [survolee, setSurvolee] = useState<string | null>(null)

  const formats: FormatCarte[] = choix ? formatsVusDe(choix, parfum) : []
  const parfums = choix?.parfums ?? []
  // Un parfum imposé passe en tête, sinon il pourrait être derrière « +N ».
  const ordre = parfums.map((_, i) => i)
  if (parfumImpose) ordre.sort((a, b) => Number(b === parfumImpose) - Number(a === parfumImpose))
  const [tout, setTout] = useState(false)
  const nomParfum = parfums[parfum] ?? product.carte?.parfum ?? (choix ? null : parfumTrouve)

  // La fiche s'ouvre d'elle-même sur la variante montrée au départ (même règle,
  // lib/product-variant) : adresse propre tant que rien n'a changé.
  const dansUrl = choix ? (parfum === 0 && parfumImpose === null ? null : montree) : impose
  const href = `/products/${product.handle}${dansUrl ? `?variant=${dansUrl}` : ''}`

  // ─── Photo ───
  const photo = choix ? photoDe(choix, survolee ?? montree) : { url: null }
  const source = photo.url ?? product.featuredImage?.url ?? null
  const estPrincipale = source === product.featuredImage?.url
  const alt = estPrincipale
    ? altImage(product.featuredImage, altProduit(product))
    : altProduit({ title: [product.title, nomParfum].filter(Boolean).join(' '), vendor: product.vendor })
  const mention = photo.autreParfum
    ? 'Photo d’un autre parfum'
    : photo.autreFormat
      ? `Photo du format ${photo.autreFormat}`
      : null

  // ─── Prix ───
  // Chaque format en stock avec son prix ; sans choix, le prix de carte (lib/product-price).
  const prixCarte = cardPriceOf(product)
  const lignesPrix: { cle: string; prix: Money; barre?: Money | null; format?: string }[] = choix
    ? prixAffiches(choix, parfum).map((f) => ({
        cle: f.libelle,
        prix: f.prix!,
        barre: f.barre,
        format: choix.formats.length > 1 ? f.libelle : undefined,
      }))
    : [{ cle: '', prix: prixCarte?.price ?? product.priceRange.minVariantPrice, barre: prixCarte?.compareAt }]
  const parfumEpuise = !!choix && !soldOut && !parfumEnStock(choix, parfum)
  // Remise de la carte : celle du plus grand format affiché qui en a une.
  const discountPct = lignesPrix.reduce<number | null>(
    (pct, l) => discountPctOf({ price: l.prix, compareAtPrice: l.barre ?? null }) ?? pct,
    null
  )

  // ─── Badges ───
  const isSante =
    isSanteProduct(product) &&
    (product.collections?.nodes?.[0]?.title ?? product.productType ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase() !== 'sante'
  const stockBas = stockBasCarte(variantes, stockAtStore)

  // Offre calculée côté serveur : retirée à la fin de la période, même si la
  // page (ISR) a été rendue avant (effet, jamais au rendu : pas d'écart
  // d'hydratation).
  const offreFin = pastilleOffre ? undefined : product.carte?.offreFin
  const [offreFinie, setOffreFinie] = useState(false)
  useEffect(() => {
    if (!offreFin) return
    const reste = Date.parse(offreFin) - Date.now()
    if (Number.isNaN(reste)) return
    if (reste <= 0) {
      setOffreFinie(true)
      return
    }
    if (reste > 24 * 60 * 60 * 1000) return
    const t = setTimeout(() => setOffreFinie(true), reste)
    return () => clearTimeout(t)
  }, [offreFin])
  const offre = pastilleOffre?.trim() || (offreFinie ? null : product.carte?.offre ?? null)

  // Par ordre d'utilité commerciale, 2 au plus, tous vrais.
  // badge-saison : couleur d'accent pendant une période du mode saison (lib/saison).
  const badges = [
    ...(offre ? [{ label: offre, className: 'badge-saison bg-ink text-white' }] : []),
    ...(discountPct ? [{ label: `-${discountPct}\u00a0%`, className: 'bg-terracotta text-white' }] : []),
    ...(stockBas ? [{ label: `Plus que ${stockBas}`, className: 'bg-white text-terracotta' }] : []),
    ...(product.carte?.nouveau ? [{ label: 'Nouveau', className: 'bg-white text-ink' }] : []),
    ...(isBestSeller(product) ? [{ label: 'Best-seller', className: 'badge-saison bg-ink text-white' }] : []),
    ...(isSante ? [{ label: 'Santé', className: 'bg-white text-ink' }] : []),
  ].slice(0, 2)

  // ─── Volet des formats ───
  const idVolet = useId()
  const carte = useRef<HTMLDivElement>(null)
  const plus = useRef<HTMLButtonElement>(null)
  const volet = useRef<HTMLDivElement>(null)
  const [ouvert, setOuvert] = useState(false)
  const [feuille, setFeuille] = useState(false)
  const [ajout, setAjout] = useState<{ id: string; fait: boolean } | null>(null)

  // Ouvert au « + » : un appui ailleurs ou Échap le referme (donc une seule carte ouverte).
  useEffect(() => {
    if (!ouvert) return
    volet.current?.querySelector<HTMLElement>('button:not(:disabled), a')?.focus({ preventScroll: true })
    const dehors = (e: PointerEvent) => {
      if (!carte.current?.contains(e.target as Node)) setOuvert(false)
    }
    const echap = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOuvert(false)
      plus.current?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', dehors)
    document.addEventListener('keydown', echap)
    return () => {
      document.removeEventListener('pointerdown', dehors)
      document.removeEventListener('keydown', echap)
    }
  }, [ouvert])

  // « Ajouté » reste affiché un instant.
  useEffect(() => {
    if (!ajout?.fait) return
    const t = setTimeout(() => setAjout(null), 1500)
    return () => clearTimeout(t)
  }, [ajout])

  const ajouter = useCallback(
    async (id: string, auClavier = false) => {
      setAjout({ id, fait: false })
      const ok = await addItem(id)
      setAjout(ok ? { id, fait: true } : null)
      // Au clavier, le volet reste ouvert : le tiroir panier rend le focus au
      // bouton du format en se fermant.
      if (ok && !auClavier) setOuvert(false)
    },
    [addItem]
  )

  // Pas de choix lisible (plus de deux options) : la feuille d'ajout rapide.
  const parFeuille = plusieurs && !versLaFiche && !choix
  // Une seule variante : « + » l'ajoute sans passer par le volet.
  const direct = !plusieurs && !versLaFiche && variant ? variant.id : null
  const precharger = () => {
    if (parFeuille) chargerProduitAjout(product.handle).catch(() => {})
  }
  function auPlus(e: React.MouseEvent) {
    if (ajout && !ajout.fait) return
    if (parFeuille) {
      precharger()
      setFeuille(true)
    } else if (direct) void ajouter(direct, e.detail === 0)
    else setOuvert(true)
  }

  function changerParfum(p: number, format?: string) {
    setChoisi({ impose, parfum: p })
    setSurvolee(null)
    // « Dispo en Chocolat » : le bouton du format devient achetable, le focus y reste.
    if (format) {
      requestAnimationFrame(() => {
        const boutons = volet.current?.querySelectorAll<HTMLButtonElement>('button[data-format]') ?? []
        Array.from(boutons)
          .find((b) => b.dataset.format === format)
          ?.focus({ preventScroll: true })
      })
    }
  }

  const fermerFeuille = useCallback(() => {
    setFeuille(false)
    plus.current?.focus()
  }, [])
  // La feuille se ferme avant l'ajout : le tiroir panier qui s'ouvre ensuite
  // garde seul la page figée (pas deux verrous de défilement imbriqués).
  const ajouterDepuisFeuille = useCallback(
    (variantId: string) => {
      setFeuille(false)
      plus.current?.focus()
      void ajouter(variantId)
    },
    [ajouter]
  )

  const etat = (id: string | undefined) => (ajout && ajout.id === id ? (ajout.fait ? 'Ajouté' : 'Ajout…') : null)
  const verbeFiche = carteCadeau ? 'Choisir le montant' : 'Composer sur la fiche'
  const titreVolet =
    !choix || formats.length < 2
      ? 'Ajouter au panier'
      : choix.axe === 'couleur'
        ? 'Choisis ta couleur, elle part au panier'
        : choix.axe === 'taille'
          ? 'Choisis ta taille, elle part au panier'
          : 'Choisis ton format, il part au panier'

  return (
    <div ref={carte} className="carte-produit group relative flex flex-col" data-ouvert={ouvert || undefined}>
      <div className="carte-photo relative aspect-[3/4] overflow-hidden bg-sage md:aspect-[4/5]">
        {/* Doublon du lien du nom, retiré du clavier et des lecteurs d'écran. */}
        <Link href={href} tabIndex={-1} aria-hidden="true" className="absolute inset-0">
          {source ? (
            <Image
              src={source}
              alt={alt}
              fill
              sizes="(max-width: 767px) 38vw, (max-width: 1060px) 26vw, 20vw"
              priority={prioritaire}
              fetchPriority={prioritaire ? 'high' : undefined}
              className={cn('carte-image object-contain', soldOut && 'opacity-40')}
            />
          ) : (
            <span className="mot-marque absolute inset-0 grid place-items-center text-[15px] text-ink/25">BODYSTART</span>
          )}
        </Link>

        <div className="pointer-events-none absolute left-2.5 right-2.5 top-2.5 z-10 flex flex-col items-start gap-1">
          {soldOut ? (
            <span className="bg-white px-2 py-1 text-[13px] font-semibold leading-tight text-ink">Épuisé</span>
          ) : (
            badges.map((b) => (
              <span key={b.label} className={cn('px-2 py-1 text-[13px] font-semibold leading-tight', b.className)}>
                {b.label}
              </span>
            ))
          )}
        </div>

        {mention && (
          <p className="pointer-events-none absolute bottom-2.5 left-2.5 right-16 text-[12px] leading-tight text-ink-mute">
            {mention}
          </p>
        )}

        {versLaFiche ? (
          !soldOut &&
          variant?.availableForSale !== false && (
            <Link href={href} aria-label={`${verbeFiche} : ${product.title}`} className="carte-plus">
              <SignePlus />
            </Link>
          )
        ) : (
          <button
            ref={plus}
            type="button"
            onClick={auPlus}
            onPointerDown={precharger}
            onFocus={precharger}
            aria-expanded={direct || parFeuille ? undefined : ouvert}
            aria-controls={direct || parFeuille ? undefined : idVolet}
            aria-haspopup={parFeuille ? 'dialog' : undefined}
            aria-busy={!!direct && !!ajout && !ajout.fait}
            aria-label={
              direct
                ? `Ajouter ${product.title} au panier`
                : `Choisir le format de ${product.title}`
            }
            className="carte-plus"
          >
            {direct && ajout ? <Coche fait={ajout.fait} /> : <SignePlus />}
          </button>
        )}

        {!soldOut && (
          <div ref={volet} id={idVolet} className="carte-volet">
            {choix ? (
              <>
                <p className="mb-2 text-[13px] font-semibold leading-tight">{titreVolet}</p>
                <div className="grid border-l border-t border-ligne md:grid-cols-[repeat(auto-fit,minmax(74px,1fr))]">
                  {formats.map((f) => {
                    const ailleurs = f.etat === 'ailleurs' && f.parfum !== undefined ? parfums[f.parfum] : null
                    const libelle = f.libelle || 'Ajouter'
                    const prix = f.prix ? formatPrice(f.prix) : ''
                    return (
                      <button
                        key={f.libelle}
                        type="button"
                        data-format={f.libelle}
                        disabled={f.etat === 'epuise'}
                        aria-label={
                          ailleurs
                            ? `${f.libelle}, disponible en ${ailleurs}. Changer de parfum`
                            : f.etat === 'epuise'
                              ? `${f.libelle}, épuisé`
                              : `Ajouter au panier : ${[product.title, nomParfum, f.libelle].filter(Boolean).join(', ')}, ${prix}`
                        }
                        onPointerEnter={(e) => {
                          if (e.pointerType !== 'touch' && f.etat === 'stock' && f.id) setSurvolee(f.id.split('/').pop()!)
                        }}
                        onPointerLeave={() => setSurvolee(null)}
                        onClick={(e) => {
                          if (ajout && !ajout.fait) return
                          if (ailleurs) changerParfum(f.parfum!, f.libelle)
                          else if (f.id) void ajouter(f.id, e.detail === 0)
                        }}
                        className={cn(
                          'carte-format',
                          f.etat === 'epuise' && 'carte-format-epuise',
                          ailleurs && 'carte-format-ailleurs',
                          etat(f.id) && 'carte-format-active'
                        )}
                      >
                        <span>{libelle}</span>
                        <small aria-live="polite">
                          {etat(f.id) ?? (ailleurs ? `Dispo en ${ailleurs}` : f.etat === 'epuise' ? 'Épuisé' : prix)}
                        </small>
                      </button>
                    )
                  })}
                </div>
              </>
            ) : versLaFiche ? (
              <Link href={href} tabIndex={-1} className="carte-achat survol-achat">
                {verbeFiche}
              </Link>
            ) : (
              // Souris seulement (le volet ne s'ouvre pas au « + » dans ces cas) :
              // hors clavier, « + » fait la même chose.
              <button type="button" tabIndex={-1} onClick={auPlus} onPointerDown={precharger} className="carte-achat survol-achat">
                {parFeuille ? 'Choisir' : (etat(direct ?? undefined) ?? 'Ajouter au panier')}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Pastilles de parfum. Rangée réservée partout : les noms d'une rangée restent alignés. */}
      <div className="-ml-[5px] mb-1 mt-2 flex min-h-[36px] flex-wrap" role={parfums.length > 1 ? 'group' : undefined} aria-label={parfums.length > 1 ? `Parfums de ${product.title}` : undefined}>
        {parfums.length > 1 &&
          choix &&
          ordre.map((p, i) => {
            const dispo = parfumEnStock(choix, p)
            const nom = `${parfums[p]}${dispo ? '' : ', épuisé'}`
            return (
              <button
                key={parfums[p]}
                type="button"
                title={nom}
                aria-label={nom}
                aria-pressed={p === parfum}
                onClick={() => changerParfum(p)}
                className={cn(
                  'pastille-parfum',
                  !dispo && 'pastille-epuisee',
                  !tout && parfums.length > PASTILLES_MOBILE + 1 && i >= PASTILLES_MOBILE && 'max-md:hidden',
                  !tout && parfums.length > PASTILLES + 1 && i >= PASTILLES && 'md:hidden'
                )}
              >
                <i style={{ background: fondParfum(parfums[p]) }} />
              </button>
            )
          })}
        {!tout && parfums.length > PASTILLES_MOBILE + 1 && (
          <button
            type="button"
            aria-label={`Voir tous les parfums de ${product.title}`}
            onClick={() => setTout(true)}
            className={cn('min-h-[36px] px-2 text-[14px] font-medium', parfums.length <= PASTILLES + 1 && 'md:hidden')}
          >
            <span className="md:hidden">+{parfums.length - PASTILLES_MOBILE}</span>
            <span className="max-md:hidden">+{parfums.length - PASTILLES}</span>
          </button>
        )}
      </div>

      <h3 className="text-[16px] font-[650] leading-[1.3]">
        <Link href={href} className="underline-offset-[3px] hover:underline">
          {product.title}
        </Link>
      </h3>
      <p className="mt-px text-[14.5px] leading-[1.35] text-ink-mute">
        {[product.vendor, nomParfum, choix && choix.formats.length > 1 ? null : product.carte?.format].filter(Boolean).join(', ')}
      </p>

      <p className={cn('mt-[7px] flex flex-wrap gap-x-4 font-[650] tabular-nums', (soldOut || parfumEpuise) && 'text-ink-mute')}>
        {lignesPrix.map((l) => (
          <span key={l.cle} className="whitespace-nowrap">
            {!choix && prixCarte?.from && <small className="mr-1 text-[14px] font-normal text-ink-mute">dès</small>}
            {formatPrice(l.prix)}
            {l.barre && <s className="ml-1.5 text-[14px] font-normal text-ink-mute">{formatPrice(l.barre)}</s>}
            {l.format && <small className="ml-1.5 text-[14px] font-normal text-ink-mute">{l.format}</small>}
          </span>
        ))}
        {parfumEpuise && <span className="font-normal">Épuisé</span>}
      </p>
      {soldOut && (
        <Link
          href={href}
          aria-label={`${product.title} épuisé : me prévenir du retour`}
          className="mt-1 inline-flex min-h-[44px] items-center self-start text-[14.5px] font-semibold underline underline-offset-[3px]"
        >
          Me prévenir du retour
        </Link>
      )}

      {feuille && (
        <FeuilleAjoutRapide
          handle={product.handle}
          titre={product.title}
          href={href}
          image={product.featuredImage}
          varianteInitiale={varianteId}
          onFermer={fermerFeuille}
          onAjouter={ajouterDepuisFeuille}
        />
      )}
    </div>
  )
}

function SignePlus() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M10 3v14M3 10h14" />
    </svg>
  )
}

function Coche({ fait }: { fait: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={cn('h-5 w-5', !fait && 'animate-spin')}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d={fait ? 'M3.5 10.500 8 15l8.500-9.500' : 'M10 3a7 7 0 1 1-7 7'} />
    </svg>
  )
}
