'use client'

import { ChevronDown } from 'lucide-react'
import { useMemo } from 'react'
import {
  getCompleteBundleVariants,
  buildBundleAxes,
  isBundleOptionAvailable,
  isBundleOptionEpuisee,
  resolveBundleVariantOnChange,
} from '@/lib/shopify/bundle'
import type { ShopifyProductVariant } from '@/lib/shopify/types'

interface BundleSelectorsV2Props {
  variants: ShopifyProductVariant[]
  selectedVariant: ShopifyProductVariant
  onVariantChange: (variant: ShopifyProductVariant) => void
}

// Types d'option qui désignent un poids/contenance : on n'ajoute pas le
// grammage en suffixe pour ces axes (il est déjà choisi explicitement).
const WEIGHT_RE = /poids|poid|weight|taille|grammage|contenance/i
const TITLE_OPTION = 'Title'

/** Parse "Sub Zero Whey Isolate (Poids)" → { productTitle, optionType }. */
function parseOptionName(name: string): { productTitle: string; optionType: string } | null {
  const m = name.match(/^(.*) \(([^)]+)\)$/)
  if (!m) return null
  return { productTitle: m[1].trim(), optionType: m[2].trim() }
}

/**
 * Sélecteurs de variante pour bundle Shopify (Shopify Bundles app).
 * Cf. tech-specs/redesign-v2-direction-artistique.md §B.Fiche pack.2
 *
 * Renderer mince : toute la logique (variantes complètes, axes, dépendance
 * entre options, résolution de variante) vit dans lib/shopify/bundle.ts
 * et est couverte par bundle.test.ts.
 *
 * Comportement clé :
 * - Axes = options nommées du bundle ("{Produit} ({Type})"), pas l'ordre
 *   des composants → robuste aux composants manquants.
 * - Dépendance : une valeur grisée si aucune variante COMPLÈTE ne l'offre
 *   avec les autres sélections en cours (ex : Sub Zero 810g ⇒ seules les
 *   saveurs existant en 810g sont proposées).
 * - Le changement remonte une variante complète au parent → le prix
 *   affiché (lié à selectedVariant dans BuyBoxV2) se met à jour.
 */
export default function BundleSelectorsV2({
  variants,
  selectedVariant,
  onVariantChange,
}: BundleSelectorsV2Props) {
  const completeVariants = useMemo(() => getCompleteBundleVariants(variants), [variants])
  const axes = useMemo(() => buildBundleAxes(completeVariants), [completeVariants])

  // Map produit → custom.format (grammage) pour suffixer les labels.
  const formatByProduct = useMemo(() => {
    const map = new Map<string, string>()
    for (const v of variants) {
      for (const c of v.components?.nodes ?? []) {
        const prod = c.productVariant?.product
        if (!prod) continue
        const mf = (prod.metafields ?? []).find((m) => m && m.key === 'format')
        const val = mf?.value?.trim()
        if (val && !map.has(prod.title)) map.set(prod.title, val)
      }
    }
    return map
  }, [variants])

  // Produits ayant un axe de poids dédié → pas de suffixe grammage sur leurs
  // autres axes (le poids est déjà un sélecteur).
  const productsWithWeightAxis = useMemo(() => {
    const s = new Set<string>()
    for (const a of axes) {
      const p = parseOptionName(a.name)
      if (p && WEIGHT_RE.test(p.optionType)) s.add(p.productTitle)
    }
    return s
  }, [axes])

  const currentSelection = useMemo(() => {
    const m: Record<string, string> = {}
    for (const o of selectedVariant.selectedOptions ?? []) m[o.name] = o.value
    return m
  }, [selectedVariant])

  const handleChange = (name: string, value: string) => {
    const next = resolveBundleVariantOnChange(completeVariants, axes, currentSelection, name, value)
    if (next) onVariantChange(next)
  }

  // On masque l'axe "Title/Default Title" (bundle mono-variante) : pas de
  // sélecteur réel à afficher.
  const realAxes = axes.filter((a) => !(a.name === TITLE_OPTION && a.values.length === 1))
  if (realAxes.length === 0) return null

  return (
    <div className="mt-6 space-y-5">
      {realAxes.map((axis) => {
        const parsed = parseOptionName(axis.name)
        const productTitle = parsed?.productTitle
        const format = productTitle ? formatByProduct.get(productTitle) : undefined
        const showFormat = !!format && !!productTitle && !productsWithWeightAxis.has(productTitle)
        const label = showFormat ? `${axis.name}, ${format}` : axis.name
        const isLocked = axis.values.length === 1

        return (
          <div key={axis.name}>
            <p className="mb-2 text-[15px] leading-tight">{label}</p>

            {isLocked ? (
              <p className="text-[15px] text-ink-mute">{axis.values[0]}, inclus dans le pack</p>
            ) : (
              <div className="relative">
                {/* 16 px sous md : iOS zoome au focus d'un select plus petit
                    (règle mobile first), ce sélecteur est au premier écran. */}
                <select
                  value={currentSelection[axis.name] ?? ''}
                  onChange={(e) => handleChange(axis.name, e.target.value)}
                  aria-label={label}
                  className="min-h-[48px] w-full cursor-pointer appearance-none rounded-bouton border border-contour bg-white py-2.5 pl-3.5 pr-11 text-[16px] font-[650] transition-colors hover:border-ink"
                >
                  {axis.values.map((val) => {
                    const avail = isBundleOptionAvailable(
                      completeVariants,
                      axes,
                      currentSelection,
                      axis.name,
                      val
                    )
                    // Combinaison inexistante : grisée. Épuisée : marquée mais
                    // choisissable (la fiche propose alors « Me prévenir »).
                    const epuisee =
                      avail && isBundleOptionEpuisee(completeVariants, axes, currentSelection, axis.name, val)
                    return (
                      <option key={val} value={val} disabled={!avail}>
                        {val}
                        {!avail || epuisee ? ' (indisponible)' : ''}
                      </option>
                    )
                  })}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2" />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
