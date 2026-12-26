/**
 * Modèle de contenu du blog (/blog).
 *
 * Les articles vivent dans src/content/blog/ sous forme de données typées
 * (pas de CMS, pas de MDX) : blocs structurés rendus par ArticleRenderer.
 * Inline autorisé dans les textes : **gras** et [libellé](/route-interne).
 * Prix d'un produit : jamais en dur, toujours {{prix:handle|12,90 €}} (résolu au
 * rendu avec le prix Shopify du moment, cf. src/lib/blog-prices.ts ; le test
 * src/content/blog/prix.test.ts le vérifie). Les montants génériques (budget,
 * fourchettes) restent en texte libre. Comparatifs de prix et phrases qui en
 * dépendent (« le moins cher ») : lib/blog-produits.
 *
 * SEO/GEO : chaque article est answer-first (excerpt = réponse en 2 phrases),
 * H2 = questions naturelles, FAQ visible en fin de page (= schema FAQPage mot
 * pour mot), maillage ≥ 2 produits + 1 catégorie, allégations UE 1924/2006.
 */

import type { SujetCalcul } from './calculs-guide'

export type ArticleBlock =
  | { type: 'p'; text: string }
  | { type: 'h3'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'steps'; items: string[] }
  /** `serre` : tient sur un téléphone sans défiler ; `masqueTel` : colonne cachée sur téléphone. */
  | { type: 'table'; headers: string[]; rows: string[][]; serre?: boolean; masqueTel?: number }
  /**
   * Comparatif de prix calculé au rendu (lib/blog-produits). En-têtes : nom,
   * format, prix, (portion), doses, prix par dose, prix pour `pour` (sans
   * `pour`, pas de dernière colonne).
   */
  | { type: 'comparatif'; id: string; headers: string[]; pour?: number; produits: ProduitCompare[] }
  /** Petit texte sous un tableau. */
  | { type: 'note'; text: string }
  /** Tableau et cartes des produits en stock, calculés au rendu (lib/calculs-guide). */
  | { type: 'calcul'; id: string }
  | { type: 'cartes' }

export interface ProduitCompare {
  handle: string
  nom: string
  /** Écrit quand la variante ne dit pas son poids. */
  format?: string
  /** Portion de l'étiquette, « 40 g ». */
  portion?: string
  /** Nombre de doses de l'étiquette, ou poids d'une dose (nombre = format ÷ poids). */
  doses: { nombre: number } | { grammes: number }
  /** Ce qu'une dose apporte (kcal, g de glucides), dans l'unité de `pour`. */
  apport?: number
}

export interface ArticleSection {
  h2: string
  blocks: ArticleBlock[]
}

export interface BlogArticle {
  slug: string
  /** H1. */
  title: string
  /** Title SEO sans suffixe global (≤ 60 car.). */
  metaTitle: string
  /** ≤ 155 car. */
  metaDescription: string
  /** Réponse directe à la question en ≤ 2 phrases (chapeau + listing + GEO). */
  excerpt: string
  /** Suite du chapeau, moins appuyée ; absente du listing. */
  excerptSuite?: string
  datePublished: string // YYYY-MM-DD
  dateModified: string
  sections: ArticleSection[]
  /** FAQ visible en fin d'article — reprise MOT POUR MOT dans le schema FAQPage. */
  faq: { q: string; a: string }[]
  /** Étapes HowTo (optionnel — émet un schema HowTo en plus). */
  howToSteps?: { name: string; text: string }[]
  /** Vitrine produits en fin d'article (handles réels). */
  products: { handle: string; label: string }[]
  /** Catégories liées (slugs de src/lib/categories.ts). */
  categories: { slug: string; label: string }[]
  /** Produits lus dans Shopify au rendu pour les blocs « calcul » et « cartes » et les {{calcul:…}} (lib/calculs-guide). */
  calculs?: SujetCalcul
  /** Autres articles liés. */
  related: string[]
}

export const BLOG_AUTHOR = {
  name: 'Adam, BodyStart Nutrition',
  url: '/about',
} as const

export function formatArticleDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}
