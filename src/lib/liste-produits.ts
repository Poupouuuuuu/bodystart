// Filtres, tri et adresse des listes de produits (refonte 2027) : « Tous les
// produits » et chaque page de rayon utilisent les mêmes.
//
// L'adresse porte tout ce que le client a choisi, pour qu'un lien, un retour
// arrière ou un rechargement retrouve la même liste :
//   ?cat=   rayon (sur /products seulement, le rayon d'une page est fixe)
//   ?tag=   famille du rayon (whey, gainer…)
//   ?parfum= famille de parfum
//   ?tri=   ventes, prix, prix-desc ou nouveautes ; absent : recommandés sur
//           /products, les plus vendus dans un rayon
//   ?obj=   objectif, venu d'anciens liens (muscle, energie…)
//
// Pur. Testé dans liste-produits.test.ts.

import { ordreRecommande } from '@/lib/catalogue'
import { parfumDeVariante, parfumEnStock, prixAffiches, varianteMontree } from '@/lib/choix-carte'
import { familleParfum, FAMILLES_PARFUM, type FamilleParfum } from '@/lib/parfums-familles'
import { availableFirst } from '@/lib/product-order'
import { cardPriceOf } from '@/lib/product-price'
import type { ShopifyProduct } from '@/lib/shopify/types'
import { dansSousCategorie, PRIORITES, SOUS_CATEGORIES, type SousCategorie } from '@/lib/sous-categories'

export interface RayonListe {
  cle: string
  label: string
  /** Types Shopify du rayon. */
  types: string[]
}

/**
 * Rayons de « Tous les produits », dans l'ordre du menu. Mêmes clés et mêmes
 * types que lib/categories, qui n'est pas importé : il embarque les textes
 * complets des rayons, trop lourds dans le navigateur. Correspondance contrôlée
 * dans le test.
 */
export const RAYONS_LISTE: RayonListe[] = [
  { cle: 'proteines', label: 'Protéines', types: ['Protéines'] },
  { cle: 'creatine', label: 'Créatine', types: ['Créatine'] },
  { cle: 'acides-amines', label: 'Acides aminés', types: ['Acides aminés'] },
  { cle: 'sante', label: 'Santé et bien-être', types: ['Santé', 'Boosters'] },
  { cle: 'barres-proteinees', label: 'Barres et boissons', types: ['Barres protéinées', 'Snacks', 'Boissons'] },
  { cle: 'glucides', label: 'Crème de riz et glucides', types: ['Glucides'] },
  { cle: 'bruleurs', label: 'Brûleurs', types: ['Brûleur'] },
  { cle: 'pre-workout', label: 'Pré-workout', types: ['Pré-workout'] },
  { cle: 'accessoires', label: 'Accessoires', types: ['Accessoires'] },
]

/** Anciens rayons à part, réunis avec « Barres et boissons » : leurs liens restent valables. */
const ANCIENS_RAYONS: Record<string, { rayon: string; famille: string }> = {
  snacks: { rayon: 'barres-proteinees', famille: 'snacks' },
  boissons: { rayon: 'barres-proteinees', famille: 'boissons' },
}

export const OBJECTIFS_LISTE: RayonListe[] = [
  { cle: 'muscle', label: 'Muscle', types: ['Protéines', 'Créatine', 'Barres protéinées', 'Acides aminés'] },
  { cle: 'energie', label: 'Énergie', types: ['Pré-workout', 'Boissons'] },
  { cle: 'recuperation', label: 'Récupération', types: ['Acides aminés', 'Santé', 'Boosters'] },
  { cle: 'sante', label: 'Santé', types: ['Santé', 'Boosters', 'Brûleur'] },
]

export const TRIS = [
  { cle: 'recommandes', label: 'Recommandés' },
  { cle: 'ventes', label: 'Les plus vendus' },
  { cle: 'prix', label: 'Prix croissant' },
  { cle: 'prix-desc', label: 'Prix décroissant' },
  { cle: 'nouveautes', label: 'Nouveautés' },
] as const
export type Tri = (typeof TRIS)[number]['cle']

/** « Recommandés » (lib/catalogue) ne vaut que pour tout le catalogue ; une page de rayon s'ouvre sur les ventes. */
export const trisDe = (rayonFixe: string | null) => (rayonFixe ? TRIS.filter((t) => t.cle !== 'recommandes') : [...TRIS])

export interface Filtres {
  rayon: string | null
  famille: string | null
  parfum: string | null
  objectif: string | null
  tri: Tri
}

export const SANS_FILTRE: Filtres = { rayon: null, famille: null, parfum: null, objectif: null, tri: 'recommandes' }

/** Filtres à l'ouverture de la page : tout le catalogue, ou un rayon. */
export const filtresDepart = (rayonFixe: string | null): Filtres =>
  rayonFixe ? { ...SANS_FILTRE, rayon: rayonFixe, tri: 'ventes' } : SANS_FILTRE

export const famillesDuRayon = (rayon: string | null): SousCategorie[] =>
  (rayon && (SOUS_CATEGORIES as Record<string, SousCategorie[]>)[rayon]) || []

const connu = (liste: readonly { cle: string }[], cle: string | null) =>
  cle && liste.some((x) => x.cle === cle) ? cle : null

/** Lit l'adresse ; une valeur inconnue est ignorée. `rayonFixe` : page d'un rayon. */
export function lireFiltres(params: Pick<URLSearchParams, 'get'>, rayonFixe: string | null = null): Filtres {
  const cat = params.get('cat')
  const ancien = rayonFixe ? undefined : ANCIENS_RAYONS[cat ?? '']
  const rayon = rayonFixe ?? ancien?.rayon ?? connu(RAYONS_LISTE, cat)
  const tag = params.get('tag') ?? ancien?.famille ?? null
  return {
    rayon,
    famille: famillesDuRayon(rayon).some((f) => f.key === tag) ? tag : null,
    parfum: connu(FAMILLES_PARFUM, params.get('parfum')),
    objectif: rayonFixe ? null : connu(OBJECTIFS_LISTE, params.get('obj')),
    tri: (connu(trisDe(rayonFixe), params.get('tri')) as Tri | null) ?? filtresDepart(rayonFixe).tri,
  }
}

/** Nouvelle chaîne de requête (« ?… » ou vide) ; les autres paramètres sont gardés. */
export function ecrireFiltres(recherche: string, f: Filtres, rayonFixe: string | null = null): string {
  const params = new URLSearchParams(recherche)
  const poser = (cle: string, valeur: string | null) => (valeur ? params.set(cle, valeur) : params.delete(cle))
  if (!rayonFixe) {
    poser('cat', f.rayon)
    poser('obj', f.objectif)
  }
  poser('tag', f.famille)
  poser('parfum', f.parfum)
  poser('tri', f.tri === filtresDepart(rayonFixe).tri ? null : f.tri)
  const q = params.toString()
  return q ? `?${q}` : ''
}

export const memesFiltres = (a: Filtres, b: Filtres) =>
  (Object.keys(SANS_FILTRE) as (keyof Filtres)[]).every((k) => a[k] === b[k])

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

function duTypes(p: ShopifyProduct, types: readonly string[]): boolean {
  const type = norm(p.productType ?? '')
  return types.some((t) => norm(t) === type)
}

const enStock = (p: ShopifyProduct) => p.availableForSale !== false && !p.carte?.epuise

/**
 * Le produit existe-t-il, en stock, dans cette famille de parfum ? Rend alors la
 * variante à montrer sur la carte (null : la carte n'a pas de choix à changer).
 */
export function dansParfum(p: ShopifyProduct, famille: string): { varianteId: string | null } | null {
  const choix = p.carte?.choix
  if (choix?.parfums) {
    const i = choix.parfums.findIndex((nom, n) => familleParfum(nom) === famille && parfumEnStock(choix, n))
    return i < 0 ? null : { varianteId: varianteMontree(choix, i) }
  }
  return p.carte?.parfum && enStock(p) && familleParfum(p.carte.parfum) === famille ? { varianteId: null } : null
}

/** Prix le plus bas écrit sur la carte, dans le parfum montré. */
function prixDeCarte(p: ShopifyProduct, varianteId: string | null): number {
  const choix = p.carte?.choix
  if (choix) {
    const prix = prixAffiches(choix, parfumDeVariante(choix, varianteId) ?? 0).map((f) => parseFloat(f.prix!.amount))
    if (prix.length) return Math.min(...prix)
  }
  return parseFloat((cardPriceOf(p)?.price ?? p.priceRange.minVariantPrice).amount)
}

export interface LigneListe {
  produit: ShopifyProduct
  varianteId: string | null
  /** Pour le tri des épuisés en fin de liste. */
  availableForSale?: boolean
}

export interface Compte {
  cle: string
  label: string
  compte: number
}

export interface Liste {
  lignes: LigneListe[]
  /** Onglets des rayons (hors rayon fixe), avec leur nombre de produits. */
  rayons: Compte[]
  /** Onglets des familles du rayon choisi. */
  familles: Compte[]
  /** Familles de parfum qui ont au moins un produit en stock ici. */
  parfums: FamilleParfum[]
  /** Produits avant tout choix de rayon. */
  catalogue: number
  /** Produits du rayon choisi, avant famille et parfum. */
  total: number
}

/**
 * `produits` arrive dans l'ordre des ventes de Shopify, caisse comprise (tri
 * « Les plus vendus ») ; « Recommandés » le retouche avant les filtres. Les épuisés vont en fin de liste quel que soit le tri
 * (lib/product-order).
 */
export function construireListe(produits: ShopifyProduct[], f: Filtres): Liste {
  const objectif = OBJECTIFS_LISTE.find((o) => o.cle === f.objectif)
  const ordre = f.tri === 'recommandes' ? ordreRecommande(produits) : produits
  const base = objectif ? ordre.filter((p) => duTypes(p, objectif.types)) : ordre
  const rayons = RAYONS_LISTE.map((r) => ({
    cle: r.cle,
    label: r.label,
    compte: base.filter((p) => duTypes(p, r.types)).length,
  })).filter((r) => r.compte > 0)

  const rayon = RAYONS_LISTE.find((r) => r.cle === f.rayon)
  const duRayon = rayon ? base.filter((p) => duTypes(p, rayon.types)) : base
  const sous = famillesDuRayon(f.rayon)
  const priorite = f.rayon ? PRIORITES[f.rayon] : undefined
  const dansFamille = (p: ShopifyProduct, cle: string) => dansSousCategorie(p.tags, cle, sous, priorite)
  const familles = sous
    .map((s) => ({ cle: s.key, label: s.label, compte: duRayon.filter((p) => dansFamille(p, s.key)).length }))
    .filter((s) => s.compte > 0)

  const deLaFamille = f.famille ? duRayon.filter((p) => dansFamille(p, f.famille!)) : duRayon
  const parfums = FAMILLES_PARFUM.filter((x) => x.cle === f.parfum || deLaFamille.some((p) => dansParfum(p, x.cle)))

  const lignes: LigneListe[] = []
  for (const produit of deLaFamille) {
    const vu = f.parfum ? dansParfum(produit, f.parfum) : { varianteId: null }
    if (vu) lignes.push({ produit, varianteId: vu.varianteId, availableForSale: enStock(produit) })
  }
  if (f.tri === 'prix' || f.tri === 'prix-desc') {
    const sens = f.tri === 'prix' ? 1 : -1
    lignes.sort((a, b) => sens * (prixDeCarte(a.produit, a.varianteId) - prixDeCarte(b.produit, b.varianteId)))
  } else if (f.tri === 'nouveautes') {
    // Sans date de création : en dernier.
    const cree = (l: LigneListe) => Date.parse(l.produit.createdAt ?? '') || 0
    lignes.sort((a, b) => cree(b) - cree(a))
  }
  return { lignes: availableFirst(lignes), rayons, familles, parfums, catalogue: base.length, total: duRayon.length }
}
