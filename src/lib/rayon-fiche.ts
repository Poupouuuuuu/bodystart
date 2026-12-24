// Rayon et guides d'une fiche produit (SEO 2, Claude Gestion le 10/10/2026).
//
// - Fil d'Ariane « Accueil > [Rayon] > [Fiche] » : rayon déduit du type
//   Shopify, comme le menu. Page catégorie quand elle existe
//   (lib/categories, Boissons et Snacks avec les barres, Boosters dans
//   Santé), ou les packs, sinon tout le catalogue. Coffrets (tag coffret-noel, ou type Shopify
//   « Coffret » comme le Pack Gamer, listé dans /packs) : rayon Packs toute
//   l'année (28/11/2026) ; avant, « Coffrets de Noël » pendant leur période,
//   le catalogue ensuite, et « Tous les produits » pour le type seul. Le
//   sur-titre de la fiche garde « Coffrets de Noël » (page produit).
// - 1 ou 2 guides par fiche, choisis dans les guides de son rayon d'après ses
//   étiquettes (gainer → guide gainer, isolate → whey ou isolate…).
//
// Pur, sans réseau. Testé dans rayon-fiche.test.ts.

import { CATEGORY_PAGES, typesDuRayon } from '@/lib/categories'
import { estCoffret } from '@/lib/coffrets'

export interface Rayon {
  label: string
  href: string
}

interface ProduitRayon {
  title?: string | null
  productType?: string | null
  tags?: string[] | null
}

const norm = (s?: string | null) =>
  (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

const CATALOGUE: Rayon = { label: 'Tous les produits', href: '/products' }
const PACKS: Rayon = { label: 'Packs', href: '/packs' }
const TYPES_PACKS = new Set(['pack', 'packs', 'coffret', 'coffrets'])

/** Rayon du fil d'Ariane visible et du BreadcrumbList (même valeur pour les deux). */
export function rayonDeFiche(p: ProduitRayon): Rayon {
  const type = norm(p.productType)
  if (estCoffret(p) || TYPES_PACKS.has(type)) return PACKS
  const categorie = CATEGORY_PAGES.find((c) => typesDuRayon(c).some((t) => norm(t) === type))
  if (categorie) return { label: categorie.label, href: `/categories/${categorie.slug}` }
  return CATALOGUE
}

/**
 * Guides par étiquette (ou par titre quand l'étiquette manque), du plus précis
 * au plus général : la première règle qui correspond donne les guides.
 */
export const GUIDES_PAR_ETIQUETTE: { types: string[]; etiquettes: string[]; titre?: RegExp; guides: string[] }[] = [
  { types: ['proteines'], etiquettes: ['gainer'], guides: ['gainer-prise-de-masse-comment-choisir', 'combien-de-proteines-par-jour'] },
  { types: ['proteines'], etiquettes: ['vegan'], guides: ['proteines-vegetales-musculation', 'combien-de-proteines-par-jour'] },
  // Protéine d'œuf : le guide des protéines végétales n'en parle pas, seulement le guide des quantités.
  { types: ['proteines'], etiquettes: ['oeuf'], guides: ['combien-de-proteines-par-jour'] },
  // Protimuscle et Native Iso Blend : le mot « native » se cherche beaucoup et s'explique (24/12/2026).
  { types: ['proteines'], etiquettes: ['native'], titre: /\bnative\b/i, guides: ['whey-native-c-est-quoi', 'quelle-whey-choisir-debutant'] },
  // Mix avant isolate : un mélange qui porte encore l'étiquette isolate n'a pas le guide whey ou isolate.
  { types: ['proteines'], etiquettes: ['mix'], guides: ['quelle-whey-choisir-debutant', 'combien-de-proteines-par-jour'] },
  { types: ['proteines'], etiquettes: ['clear whey', 'clear-whey'], guides: ['clear-whey-c-est-quoi', 'whey-ou-isolate-quelle-difference'] },
  { types: ['proteines'], etiquettes: ['isolate'], guides: ['whey-ou-isolate-quelle-difference', 'quand-prendre-sa-whey'] },
  { types: ['proteines'], etiquettes: ['whey'], guides: ['quelle-whey-choisir-debutant', 'quand-prendre-sa-whey'] },
  { types: ['bruleur'], etiquettes: ['carnitine', 'l-carnitine'], guides: ['l-carnitine-liquide-ou-gelules', 'comment-faire-une-seche'] },
  // Packs : le guide qui parle de leur contenu, reconnu par le titre.
  { types: ['pack'], etiquettes: [], titre: /carnitine/i, guides: ['l-carnitine-liquide-ou-gelules', 'comment-faire-une-seche'] },
  { types: ['pack'], etiquettes: [], titre: /d[ée]butant/i, guides: ['complements-debutant-musculation', 'quelle-whey-choisir-debutant'] },
  { types: ['pack'], etiquettes: [], titre: /petit[- ]d[ée]j/i, guides: ['combien-de-proteines-par-jour', 'creme-de-riz-musculation'] },
  { types: ['pack'], etiquettes: [], titre: /collag[èe]ne/i, guides: ['collagene-bienfaits-comment-choisir'] },
  { types: ['glucides'], etiquettes: ['creme-de-riz'], titre: /cr[eè]me de riz|cream of rice/i, guides: ['creme-de-riz-musculation', 'prise-de-masse-complements-et-organisation'] },
  { types: ['acides amines'], etiquettes: ['eaa', 'bcaa'], guides: ['eaa-ou-bcaa-lequel-prendre'] },
  { types: ['acides amines'], etiquettes: ['citrulline', 'arginine', 'beta-alanine', 'pump'], guides: ['pre-workout-avec-ou-sans-cafeine'] },
  { types: ['sante'], etiquettes: ['vitamine-d'], titre: /\bvitamin[e]?\s*d3?\b/i, guides: ['vitamine-d-combien-quand-pourquoi'] },
  { types: ['sante'], etiquettes: ['magnesium'], guides: ['magnesium-bienfaits-quelle-forme-choisir', 'mieux-dormir-recuperation'] },
  { types: ['sante'], etiquettes: ['collagene'], guides: ['collagene-bienfaits-comment-choisir'] },
  { types: ['sante'], etiquettes: ['multivitamine', 'multivitamines'], guides: ['multivitamines-utile-comment-choisir', 'complements-apres-40-ans'] },
  { types: ['sante'], etiquettes: ['sommeil', 'ashwagandha'], guides: ['mieux-dormir-recuperation'] },
  { types: ['boissons'], etiquettes: ['proteine', 'pret-a-boire'], guides: ['combien-de-proteines-par-jour'] },
  { types: ['boissons'], etiquettes: ['energy', 'cafeine', 'preworkout', 'pre-workout'], guides: ['pre-workout-avec-ou-sans-cafeine'] },
]

/** Sans étiquette qui parle : les guides du rayon, ou ceux-ci pour les types sans page à eux. */
export const GUIDES_PAR_TYPE: Record<string, string[]> = {
  snacks: ['combien-de-proteines-par-jour'],
  boosters: ['complements-debutant-musculation'],
  'acides amines': ['complements-debutant-musculation'],
  sante: ['complements-apres-40-ans'],
  proteines: ['combien-de-proteines-par-jour', 'quelle-whey-choisir-debutant'],
}

/** Slugs des 1 ou 2 guides liés à la fiche (vide pour accessoires, packs, coffrets). */
export function guidesDeFiche(p: ProduitRayon, max = 2): string[] {
  if (estCoffret(p)) return []
  const type = norm(p.productType)
  const etiquettes = new Set((p.tags ?? []).map(norm))
  const regle = GUIDES_PAR_ETIQUETTE.find(
    (r) => r.types.includes(type) && (r.etiquettes.some((e) => etiquettes.has(norm(e))) || r.titre?.test(p.title ?? '')),
  )
  if (regle) return regle.guides.slice(0, max)
  if (GUIDES_PAR_TYPE[type]) return GUIDES_PAR_TYPE[type].slice(0, max)
  const categorie = CATEGORY_PAGES.find((c) => norm(c.productType) === type)
  return (categorie?.guides ?? []).map((g) => g.slug).slice(0, max)
}
