// Pages de marque (/marques/[slug]). Textes de Digital, 22 et 24/12/2026. Jamais
// « revendeur officiel ». Aucun prix écrit : les produits en stock sont lus dans
// Shopify au rendu. **gras** et [libellé](/route) comme dans les guides.
import { familyOf } from '@/lib/merchandising'
import { BLOG_ARTICLES } from './blog'

export interface PageMarque {
  slug: string
  /** Champ « vendor » de Shopify, à l'identique. */
  vendor: string
  metaTitle: string
  metaDescription: string
  h1: string
  chapeau: string
  presentation: string[]
  /** Ligne fixe sous les produits. */
  comptoir?: string
  pourquoi: string[]
  /** Réponses : {{epuise:handle}}phrase{{fin}} selon le stock, comme dans les guides. */
  faq: { q: string; a: string }[]
}

const RETRAIT = { q: 'Peut-on retirer sa commande en boutique ?', a: "Oui, gratuitement et tout de suite, aux heures d'ouverture." }
const VOIR = "**Tu le vois avant de l'acheter** : boutique ouverte du lundi au samedi de 11 h à 19 h, au 8 rue du Pont des Landes à Coignières."

const SLUG_RIZ = 'creme-de-riz-musculation'
/** Le guide s'il est en ligne, sinon le rayon. */
const GUIDE_RIZ = BLOG_ARTICLES.some((a) => a.slug === SLUG_RIZ) ? `/blog/${SLUG_RIZ}` : '/categories/glucides'

export const PAGES_MARQUES: PageMarque[] = [
  {
    // N'affirmer aucun lieu de fabrication tant que la marque n'a pas répondu par écrit (mail du 23/12/2026).
    slug: 'nutrimuscle',
    vendor: 'Nutrimuscle',
    metaTitle: 'Nutrimuscle à Coignières : Protimuscle et Iso Blend',
    metaDescription:
      'Nutrimuscle en boutique à Coignières (78) : Whey Native Protimuscle, Native Iso Blend, crème de riz, muesli protéiné. Retrait immédiat ou livraison.',
    h1: 'Nutrimuscle en boutique à Coignières',
    chapeau:
      "On a les protéines Nutrimuscle en rayon dans notre boutique de Coignières (Yvelines), et en ligne avec livraison partout en France : la Whey Native Protimuscle, la Native Iso Blend, la crème de riz, le muesli protéiné et, selon le stock, la protéine d'œuf. Tu peux voir le pot, demander conseil et repartir avec.",
    presentation: [
      "C'est une marque française de nutrition sportive. Sa spécialité : les protéines **natives**, filtrées directement à partir du lait, sans passer par la fabrication du fromage.",
      'Pour en savoir plus sur l’origine des wheys, voir notre guide [Whey française : laquelle choisir](/blog/whey-francaise-laquelle-choisir).',
    ],
    pourquoi: [
      VOIR,
      "**Tu l'as tout de suite** : commande en ligne et retrait gratuit et immédiat en boutique, ou livraison en point relais ou à domicile partout en France.",
      '**On te conseille** : Protimuscle ou Iso Blend, quel format, quel parfum. Voir aussi [Whey ou isolate : quelle différence](/blog/whey-ou-isolate-quelle-difference).',
    ],
    faq: [
      {
        q: 'Où acheter Nutrimuscle en boutique ?',
        a: 'Chez nous, à Coignières (Yvelines, 78) : les produits Nutrimuscle sont en rayon, et sur bodystart-nutrition.fr avec livraison partout en France. Les produits en stock sont listés sur cette page.',
      },
      {
        q: 'Whey native ou whey classique : quelle différence ?',
        a: "La plupart des wheys viennent du petit-lait qui reste quand on fait du fromage. Une whey native est filtrée directement à partir du lait. Les deux restent une source de protéines ; ce qui change, c'est le procédé. Le détail est dans notre guide [Whey native : ce que ça veut dire](/blog/whey-native-c-est-quoi).",
      },
      {
        q: 'Protimuscle ou Native Iso Blend ?',
        a: "La **Protimuscle** associe 58 % d'isolat de protéines de lait, riche en caséine, et 35 % de whey native : 23,1 g de protéines par dose de 30 g (Chocolat). La **Native Iso Blend** associe à parts égales un isolat de whey et un isolat de protéines de lait : 23,9 g de protéines par dose de 30 g (Chocolat). Les deux mélangent une protéine dite rapide (la whey) et une protéine dite lente (la caséine). L'Iso Blend est la plus riche des deux : 79,7 g de protéines pour 100 g, contre 77 g. Valeurs des étiquettes, reprises sur chaque fiche.",
      },
      {
        q: 'Vous avez encore la Musclewhey ?',
        a: "On ne la réassortit plus : en rayon, c'est la Native Iso Blend qui prend sa place. Notre guide [Musclewhey : par quoi la remplacer](/blog/musclewhey-par-quoi-la-remplacer) compare les protéines qui s'en rapprochent.",
      },
      RETRAIT,
    ],
  },
  {
    slug: 'dy-nutrition',
    vendor: 'DY Nutrition',
    metaTitle: 'DY Nutrition en France : ShadoWhey et gainers en boutique',
    metaDescription:
      'DY Nutrition, la marque de Dorian Yates : wheys ShadoWhey, gainers et vitamines en rayon à Coignières (78), et livrés partout en France.',
    h1: 'DY Nutrition en France, en boutique à Coignières',
    chapeau:
      'Les produits DY Nutrition, la marque de Dorian Yates, sont en rayon dans notre boutique de Coignières (Yvelines), et en ligne avec livraison partout en France. Wheys ShadoWhey, gainers Metabolic Mass et Game Changer, et une gamme de vitamines et de compléments santé.',
    presentation: [
      "C'est la marque de compléments fondée par Dorian Yates, six fois Mr. Olympia (de 1992 à 1997).",
      "Ce qu'on en voit au comptoir : quand on a mis du DY en rayon, nos clients l'ont adopté. Les gainers Metabolic Mass et Game Changer font partie de nos gainers les plus vendus.",
    ],
    comptoir: 'Les pré-workouts et certains brûleurs DY sont seulement en boutique : demande-nous conseil.',
    pourquoi: [
      VOIR,
      "**Tu l'as tout de suite** : commande en ligne et retrait immédiat en boutique, ou livraison en point relais ou à domicile partout en France.",
      '**On te conseille** : quel gainer pour ton objectif, quelle whey pour ta digestion. Voir aussi notre [guide gainer](/blog/gainer-prise-de-masse-comment-choisir).',
    ],
    faq: [
      {
        q: 'Où acheter DY Nutrition en France ?',
        a: 'Chez nous, en boutique à Coignières (Yvelines, 78) et sur bodystart-nutrition.fr, avec livraison partout en France. Les produits en stock sont listés sur cette page.',
      },
      {
        q: 'Quelle différence entre ShadoWhey 100 % et ShadoWhey Isolate ?',
        a: "La ShadoWhey 100 % est une whey classique. L'Isolate est plus filtrée : plus de protéines et moins de lactose par dose. Notre guide [Whey ou isolate](/blog/whey-ou-isolate-quelle-difference) détaille la différence. Les valeurs exactes sont sur chaque fiche.{{epuise:shadowhey-isolate-whey-isolate-2-kg}} En ce moment, l'Isolate est en rupture : laisse ton e-mail [sur sa fiche](/products/shadowhey-isolate-whey-isolate-2-kg), on te prévient si elle revient.{{fin}}",
      },
      {
        q: 'Metabolic Mass ou Game Changer Mass ?',
        a: 'Les deux font environ 600 kcal par dose de 150 g. Game Changer a plus de protéines (48 g, contre 42 g), Metabolic Mass contient de la créatine (3,7 g par dose) et vient en sac de 6 kg. Tout est comparé dans notre [guide gainer](/blog/gainer-prise-de-masse-comment-choisir).',
      },
      RETRAIT,
    ],
  },
  {
    slug: 'per4m',
    vendor: 'PER4M',
    metaTitle: 'PER4M en France : Isolate Zero et créatine en boutique',
    metaDescription:
      'PER4M en France : Isolate Zero, whey, créatine, crème de riz et pancakes protéinés, en rayon à Coignières (78) et livrés partout en France.',
    h1: 'PER4M en France, en boutique à Coignières',
    // « et sirop zéro » retiré le 23/12/2026 : vendu en caisse seulement.
    chapeau:
      'Les produits PER4M, marque britannique de nutrition sportive, sont en rayon dans notre boutique de Coignières (Yvelines), et en ligne avec livraison partout en France : Isolate Zero, whey, créatine, crème de riz et pancakes protéinés.',
    presentation: [
      "C'est une marque britannique, connue pour ses saveurs gourmandes et pour une gamme qui va des protéines aux produits du petit-déjeuner (crème de riz, pancakes).",
      "Ce qu'on en voit au comptoir : comme pour DY, nos clients ont apprécié de trouver PER4M en boutique.",
    ],
    pourquoi: [
      VOIR,
      "**Tu l'as tout de suite** : commande en ligne et retrait immédiat en boutique, ou livraison partout en France.",
      `**On te conseille** : notre [${GUIDE_RIZ.startsWith('/blog') ? 'guide crème de riz' : 'rayon glucides'}](${GUIDE_RIZ}) compare la PER4M aux autres.`,
    ],
    faq: [
      {
        q: 'Où acheter PER4M en France ?',
        a: 'Chez nous, en boutique à Coignières (Yvelines, 78) et sur bodystart-nutrition.fr, avec livraison partout en France.',
      },
      {
        q: 'Les produits PER4M sont-ils envoyés du Royaume-Uni ?',
        a: 'Non, quand tu commandes chez nous : ils sont déjà en stock à Coignières et partent de France.',
      },
      {
        q: 'La crème de riz PER4M contient-elle du sel ?',
        a: 'Non : 0 g de sel pour 100 g (étiquette de la saveur White Chocolate Hazelnut). Le détail est sur la fiche.',
      },
      RETRAIT,
    ],
  },
]

/** Ordre des produits d'une page (Gestion, 23/12/2026) : on y vient d'abord pour les protéines. */
function rang(p: { title: string; productType?: string | null; tags?: string[] | null }): number {
  switch (familyOf(p)) {
    case 'proteine':
    case 'gainer':
      return 0
    case 'acides-amines':
      return /\b(eaa|bcaa)\b/i.test(p.title) ? 1 : 2
    case 'creatine':
      return 2
    case 'sante':
      return 3
    default:
      return 4
  }
}

/**
 * Protéines et gainers, EAA, créatine et glutamine, santé, le reste. Dans un
 * groupe, du plus en stock au moins en stock (Gestion, 24/12/2026) : un dernier
 * pot d'une gamme arrêtée ne passe pas devant. Stock inconnu : l'ordre reçu (ventes) est gardé.
 */
export function ordonnerMarque<T extends Parameters<typeof rang>[0] & { handle?: string }>(produits: T[], stocks: Record<string, number> = {}): T[] {
  const stock = (p: T) => stocks[p.handle ?? ''] ?? 0
  return [...produits].sort((a, b) => rang(a) - rang(b) || stock(b) - stock(a))
}

/** Page de la marque d'un produit, ou null. */
export function pageDeMarque(vendor: string | null | undefined): PageMarque | null {
  const v = (vendor ?? '').trim().toLowerCase()
  return PAGES_MARQUES.find((m) => m.vendor.toLowerCase() === v) ?? null
}
