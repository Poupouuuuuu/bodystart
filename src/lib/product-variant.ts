// ============================================================
// Variante affichée à l'ouverture d'une fiche produit
// ============================================================
// 1. Lien avec ?variant=<ID numérique> (pubs dynamiques Meta, canal Facebook &
//    Instagram, redirection de la boutique myshopify) : CETTE variante, même
//    épuisée, pour montrer ce que la pub montrait. Rendue par le serveur
//    (/products/[handle]/v/[variante]), et relue dans le navigateur en secours.
// 2. Sinon le parfum montré sur la carte produit (celui qui a le plus de formats
//    en stock), dans son plus PETIT format en stock : le prix annoncé dans les
//    listes (24/12/2026, lib/choix-carte varianteOuverte ; la photo des cartes
//    reste celle du plus grand, règle de l'utilisateur du 22/12/2026). Sans choix
//    lisible, la première disponible.
// Les packs gardent leur règle (pickInitialBundleVariant, lib/shopify/bundle) ;
// seules leurs variantes complètes peuvent être choisies par ?variant=.

import { formatPoids } from '@/lib/typo'
import { construireChoix, gidVariante, varianteOuverte, type VarianteBrute } from '@/lib/choix-carte'

interface VariantLike {
  id: string
  availableForSale: boolean
}

/** Première variante disponible, sinon la première (undefined si la liste est vide). */
export function pickDefaultVariant<T extends VariantLike>(variants: T[]): T | undefined {
  return variants.find((v) => v.availableForSale) ?? variants[0]
}

/** Variante d'ouverture de la fiche : parfum de la carte, plus petit format en stock (hors packs). */
export function pickOpeningVariant<T extends VarianteBrute & { id: string }>(
  variants: T[],
  imagePrincipale: string | null | undefined
): T | undefined {
  const choix = construireChoix(variants, { imagePrincipale })
  const numero = choix && varianteOuverte(choix, 0)
  const ouverte = numero ? variants.find((v) => v.id === gidVariante(numero)) : undefined
  return ouverte?.availableForSale ? ouverte : pickDefaultVariant(variants)
}

/**
 * Variante désignée par ?variant=<ID numérique> dans une chaîne de recherche
 * (ex. window.location.search), si elle fait partie de la liste.
 */
export function variantFromSearch<T extends { id: string }>(
  variants: T[],
  search: string | null | undefined
): T | undefined {
  if (!search) return undefined
  let wanted: string | null
  try {
    wanted = new URLSearchParams(search).get('variant')
  } catch {
    return undefined
  }
  wanted = wanted?.trim() ?? null
  if (!wanted || !/^\d+$/.test(wanted)) return undefined
  // GID Shopify : gid://shopify/ProductVariant/<ID numérique>
  return variants.find((v) => v.id.split('/').pop() === wanted)
}

/**
 * Numéros des variantes en vente dont le prix n'est pas celui de la variante
 * d'ouverture : pour elles, ouvrir la fiche sans tenir compte du lien
 * afficherait un prix faux. Hors packs (un seul prix par pack).
 */
export function variantesAutrePrix(p: {
  featuredImage?: { url: string } | null
  variants: { nodes: (VarianteBrute & { id: string; price: { amount: string } })[] }
}): string[] {
  const variantes = p.variants.nodes
  const prix = pickOpeningVariant(variantes, p.featuredImage?.url)?.price.amount
  return variantes.filter((v) => v.availableForSale && Number(v.price.amount) !== Number(prix)).map((v) => v.id.split('/').pop()!)
}

/**
 * Image de galerie à montrer en premier. On garde l'image principale (index 0,
 * comme avant) tant que la fiche s'ouvre sur la première variante ; sinon
 * l'image dédiée de la variante d'ouverture, si elle existe dans la galerie.
 */
export function initialImageIndex(
  images: { url: string }[],
  variants: { id: string }[],
  opening: { id: string; image?: { url: string } | null } | undefined
): number {
  const url = opening?.image?.url
  if (!opening || !url || opening.id === variants[0]?.id) return 0
  const i = images.findIndex((img) => img.url === url)
  return i >= 0 ? i : 0
}

interface VariantOptions {
  title: string
  selectedOptions?: { name: string; value: string }[] | null
}

const DEFAULT_TITLE = 'Default Title'

/**
 * Choix affiché dans la barre d'achat fixe de la fiche (28/11/2026) : les
 * valeurs des options qui changent d'une variante à l'autre (saveur, format,
 * formule d'un pack comme « Jour »), dans l'ordre Shopify, séparées par une
 * virgule et poids à la française (« Chocolat, 2,27 kg »). Une option qui a la même
 * valeur partout (format unique) n'apprend rien au client : elle est omise.
 * null pour un produit à variante unique. Sans selectedOptions, le titre
 * Shopify « Saveur / Format » sert de repli.
 */
export function libelleVariante(variante: VariantOptions, variantes: VariantOptions[]): string | null {
  if (variantes.length <= 1) return null
  const options = (variante.selectedOptions ?? []).filter((o) => o.value && o.value !== DEFAULT_TITLE)
  let valeurs: string[]
  if (options.length > 0) {
    const valeurDe = (v: VariantOptions, nom: string) => v.selectedOptions?.find((o) => o.name === nom)?.value
    const changeantes = options.filter((o) => variantes.some((v) => valeurDe(v, o.name) !== o.value))
    valeurs = (changeantes.length > 0 ? changeantes : options).map((o) => o.value)
  } else {
    valeurs = variante.title.split(' / ').filter((t) => t && t !== DEFAULT_TITLE)
  }
  const libelle = formatPoids(valeurs.map((v) => v.trim()).filter(Boolean).join(', '))
  return libelle || null
}
