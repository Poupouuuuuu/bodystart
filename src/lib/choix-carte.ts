// Parfums et formats choisis directement sur la carte produit (refonte 2027).
//
// Le serveur réduit toutes les variantes d'un produit à une forme courte et
// déjà triée (construireChoix, appelé par resumeCarte) : environ 110 produits
// partent dans la charge de /products. La carte n'a plus qu'à lire.
//
// Règles de l'utilisateur (22/12/2026), valables aussi pour la fiche :
// - parfum affiché au départ : le plus de formats en stock, puis une photo du
//   bon format, puis l'ordre de Shopify ;
// - photo = le plus grand format en stock de ce parfum, jamais un format épuisé
//   tant qu'un autre est en stock ; sans photo de ce format, on le dit ;
// - un format vide dans ce parfum mais en stock dans un autre s'affiche
//   « Dispo en Chocolat » ; « Épuisé » seulement si aucun parfum ne l'a.
//
// Pas de choix sur la carte (null), qui garde alors la feuille d'ajout rapide
// ou la fiche : une seule variante, plus de deux options, ou deux options sans
// parfum. Au 22/12/2026, seuls les packs sont dans ce cas.
//
// Pur. Testé dans choix-carte.test.ts.

import type { Money } from '@/lib/product-price'

/** Variante brute, lue dans prixVariantes (queries/products). */
export interface VarianteBrute {
  id?: string
  availableForSale: boolean
  currentlyNotInStock?: boolean | null
  price: Money
  compareAtPrice: Money | null
  selectedOptions?: { name: string; value: string }[] | null
  image?: { url: string } | null
}

/** [numéro de variante, parfum, format, prix, en stock, photo (-1 : aucune), prix barré] ; montants en centimes. */
export type VarianteCompacte = [
  id: string,
  parfum: number,
  format: number,
  prix: number,
  stock: 0 | 1,
  photo: number,
  barre?: number,
]

export interface ChoixCarte {
  /** Ordre d'affichage, le premier est montré au départ. Absent : pas d'option de parfum. */
  parfums?: string[]
  /** Du plus petit au plus grand ; un seul, vide, quand le format n'est écrit nulle part. */
  formats: string[]
  /** Ce que la 2e option décrit, quand ce n'est pas un format. */
  axe?: 'couleur' | 'taille'
  variantes: VarianteCompacte[]
  photos?: string[]
}

export type EtatFormat = 'stock' | 'ailleurs' | 'epuise'

export interface FormatCarte {
  libelle: string
  etat: EtatFormat
  /** gid de la variante, pour le panier. Absent si ce parfum n'existe pas dans ce format. */
  id?: string
  prix?: Money
  /** Prix barré réel. */
  barre?: Money
  /** etat « ailleurs » : le parfum qui l'a en stock. */
  parfum?: number
}

export interface PhotoCarte {
  /** null : aucune photo de ce parfum, montrer l'image principale. */
  url: string | null
  /** Format de la photo, quand ce n'est pas celui demandé. */
  autreFormat?: string
  /** La photo montrée est celle d'un autre parfum. */
  autreParfum?: boolean
}

const PREFIXE = 'gid://shopify/ProductVariant/'
const DEVISE = 'EUR'

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const estParfum = (nom: string) => /^(saveur|parfum|gout|arome)s?$/.test(norm(nom))
const centimes = (m: Money) => Math.round(parseFloat(m.amount) * 100)
const argent = (c: number): Money => ({ amount: (c / 100).toFixed(2), currencyCode: DEVISE })
const enStock = (v: VarianteBrute) => v.availableForSale && v.currentlyNotInStock !== true

const UNITES: Record<string, [grandeur: string, facteur: number]> = {
  mg: ['masse', 0.001],
  g: ['masse', 1],
  kg: ['masse', 1000],
  ml: ['volume', 1],
  cl: ['volume', 10],
  l: ['volume', 1000],
}

/** « 2,25 kg » → ['masse', 2250] ; « 60 gélules » → ['gelules', 60] ; sinon null. */
function quantite(format: string): [string, number] | null {
  const m = /^(\d+(?:[.,]\d+)?)\s*(\p{L}+)/u.exec(norm(format))
  if (!m) return null
  const [grandeur, facteur] = UNITES[m[2]] ?? [m[2], 1]
  return [grandeur, parseFloat(m[1].replace(',', '.')) * facteur]
}

/** Du plus petit au plus grand ; au prix le plus bas quand les quantités ne se comparent pas. */
function trierFormats(formats: string[], prixMini: (format: string) => number): string[] {
  const q = new Map(formats.map((f) => [f, quantite(f)]))
  const comparables = new Set(formats.map((f) => q.get(f)?.[0] ?? f)).size === 1
  return [...formats].sort((a, b) =>
    comparables ? (q.get(a)?.[1] ?? 0) - (q.get(b)?.[1] ?? 0) : prixMini(a) - prixMini(b)
  )
}

interface Lue {
  brute: VarianteBrute
  id: string
  parfum: string
  format: string
  prix: number
  stock: boolean
  photo: string | null
}

/**
 * `formatSeul` : format écrit sur la fiche (métachamp), quand le parfum est la
 * seule option. `libelleFormat` met en forme une valeur (« 2.27kg » → « 2,27 kg »).
 *
 * `imagePrincipale` : l'API Storefront la renvoie pour toute variante sans photo
 * à elle. Elle appartient au parfum de la première variante qui la porte (vrai
 * sur tout le catalogue, contrôlé le 22/12/2026) ; un autre parfum qui la porte
 * aussi n'a donc pas de photo.
 */
export function construireChoix(
  variantes: readonly VarianteBrute[],
  {
    formatSeul = null,
    imagePrincipale = null,
    libelleFormat = (v) => v,
  }: { formatSeul?: string | null; imagePrincipale?: string | null; libelleFormat?: (valeur: string) => string } = {}
): ChoixCarte | null {
  if (variantes.length < 2) return null
  const noms = [...new Set(variantes.flatMap((v) => (v.selectedOptions ?? []).map((o) => o.name)))]
  const optionParfum = noms.find(estParfum)
  const autres = noms.filter((n) => n !== optionParfum)
  if (noms.length === 0 || autres.length > 1) return null
  const optionFormat = autres[0]

  const lues: Lue[] = []
  for (const v of variantes) {
    if (!v.id?.startsWith(PREFIXE)) return null
    const valeur = (nom: string | undefined) => v.selectedOptions?.find((o) => o.name === nom)?.value
    const parfum = valeur(optionParfum)
    const format = valeur(optionFormat)
    if ((optionParfum && !parfum) || (optionFormat && !format)) return null
    lues.push({
      brute: v,
      id: v.id.slice(PREFIXE.length),
      parfum: parfum ?? '',
      format: format ? libelleFormat(format) : (formatSeul ?? ''),
      prix: centimes(v.price),
      stock: enStock(v),
      photo: v.image?.url ?? null,
    })
  }
  const proprietaire = lues.find((v) => v.photo && v.photo === imagePrincipale)?.parfum
  for (const v of lues) if (v.photo === imagePrincipale && v.parfum !== proprietaire) v.photo = null

  const formats = trierFormats([...new Set(lues.map((v) => v.format))], (f) =>
    Math.min(...lues.filter((v) => v.format === f).map((v) => v.prix))
  )
  // Ordre des parfums : formats en stock, puis photo du plus grand format en stock.
  const parfums = [...new Set(lues.map((v) => v.parfum))]
  const rangs = new Map(
    parfums.map((p) => {
      const dispo = lues.filter((v) => v.parfum === p && v.stock)
      const grand = dispo.reduce<Lue | null>(
        (a, v) => (a && formats.indexOf(a.format) >= formats.indexOf(v.format) ? a : v),
        null
      )
      return [p, dispo.length * 2 + (grand?.photo ? 1 : 0)]
    })
  )
  parfums.sort((a, b) => rangs.get(b)! - rangs.get(a)!)

  const photos = [...new Set(lues.flatMap((v) => (v.photo ? [v.photo] : [])))]
  const axe = optionFormat ? norm(optionFormat) : ''
  return {
    ...(optionParfum ? { parfums } : {}),
    formats,
    ...(axe === 'couleur' || axe === 'taille' ? { axe } : {}),
    variantes: lues.map((v): VarianteCompacte => {
      const base = [
        v.id,
        parfums.indexOf(v.parfum),
        formats.indexOf(v.format),
        v.prix,
        v.stock ? 1 : 0,
        v.photo ? photos.indexOf(v.photo) : -1,
      ] as const
      const barre = v.brute.compareAtPrice ? centimes(v.brute.compareAtPrice) : 0
      return barre > v.prix ? [...base, barre] : [...base]
    }),
    ...(photos.length ? { photos } : {}),
  }
}

/** Variantes d'un parfum, du plus petit au plus grand format. */
const duParfum = (c: ChoixCarte, parfum: number) =>
  c.variantes.filter((v) => v[1] === parfum).sort((a, b) => a[2] - b[2])

const dernier = <T>(liste: T[]): T | undefined => liste[liste.length - 1]

export const gidVariante = (numero: string) => PREFIXE + numero

export function parfumEnStock(c: ChoixCarte, parfum: number): boolean {
  return c.variantes.some((v) => v[1] === parfum && v[4] === 1)
}

/** Parfum d'une variante (numéro), null si elle n'est pas dans la liste. */
export function parfumDeVariante(c: ChoixCarte, numero: string | null | undefined): number | null {
  return c.variantes.find((v) => v[0] === numero)?.[1] ?? null
}

/** Variante montrée pour ce parfum (numéro) : le plus grand format en stock, sinon le plus grand. */
export function varianteMontree(c: ChoixCarte, parfum: number): string | null {
  const v = duParfum(c, parfum)
  return (dernier(v.filter((x) => x[4] === 1)) ?? dernier(v))?.[0] ?? null
}

/**
 * Variante sur laquelle la fiche s'ouvre pour ce parfum (numéro) : le plus petit
 * format en stock, celui du prix « dès » annoncé dans les listes (24/12/2026 : une
 * whey annoncée 44,90 € s'ouvrait à 89,90 €). La photo des listes, elle, reste
 * celle du plus grand format (varianteMontree). Couleur, taille : même variante.
 */
export function varianteOuverte(c: ChoixCarte, parfum: number): string | null {
  if (c.axe) return varianteMontree(c, parfum)
  const v = duParfum(c, parfum)
  return (v.find((x) => x[4] === 1) ?? v[0])?.[0] ?? null
}

/** Première variante en stock dans ce format (numéro), dans l'ordre des parfums ; null s'il n'y en a pas. */
export function varianteDuFormat(c: ChoixCarte, libelle: string): string | null {
  const plat = (t: string) => t.replace(/\s/g, '').toLowerCase()
  const format = c.formats.findIndex((f) => plat(f) === plat(libelle))
  return c.variantes.filter((v) => v[2] === format && v[4] === 1).sort((a, b) => a[1] - b[1])[0]?.[0] ?? null
}

/** Tous les formats du produit, vus depuis ce parfum. */
export function formatsVusDe(c: ChoixCarte, parfum: number): FormatCarte[] {
  return c.formats.map((libelle, format): FormatCarte => {
    const v = c.variantes.find((x) => x[1] === parfum && x[2] === format)
    const propre = v
      ? { id: gidVariante(v[0]), prix: argent(v[3]), ...(v[6] ? { barre: argent(v[6]) } : {}) }
      : {}
    if (v?.[4] === 1) return { libelle, etat: 'stock', ...propre }
    // Parfums déjà dans l'ordre d'affichage : le plus petit indice est le premier proposé.
    const ailleurs = c.variantes.filter((x) => x[2] === format && x[4] === 1).map((x) => x[1])
    if (ailleurs.length) return { libelle, etat: 'ailleurs', ...propre, parfum: Math.min(...ailleurs) }
    return { libelle, etat: 'epuise', ...propre }
  })
}

/** Prix affichés sous la carte : chaque format en stock de ce parfum, sinon le moins cher. */
export function prixAffiches(c: ChoixCarte, parfum: number): FormatCarte[] {
  const tous = formatsVusDe(c, parfum).filter((f) => f.prix)
  const dispo = tous.filter((f) => f.etat === 'stock')
  return dispo.length ? dispo : tous.slice(0, 1)
}

/**
 * Photo à montrer pour cette variante (numéro) : la sienne, sinon un autre
 * format du même parfum (en stock d'abord), sinon l'image principale. Ce qui ne
 * correspond pas est signalé.
 */
export function photoDe(c: ChoixCarte, numero: string | null): PhotoCarte {
  const v = c.variantes.find((x) => x[0] === numero)
  if (!v) return { url: null }
  const url = (x: VarianteCompacte) => c.photos?.[x[5]] ?? null
  if (v[5] >= 0) return { url: url(v) }
  const avecPhoto = duParfum(c, v[1]).filter((x) => x[5] >= 0)
  const repli = dernier(avecPhoto.filter((x) => x[4] === 1)) ?? dernier(avecPhoto)
  if (repli) return { url: url(repli), ...(repli[2] !== v[2] ? { autreFormat: c.formats[repli[2]] } : {}) }
  return { url: null, ...(c.parfums && c.parfums.length > 1 ? { autreParfum: true } : {}) }
}
