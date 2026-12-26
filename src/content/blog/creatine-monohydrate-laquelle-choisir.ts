import type { BlogArticle } from '@/lib/blog'

// Texte de Digital relu par Gestion (26/12/2026). Allégation créatine : Règlement
// (UE) n° 432/2012. Creapure : creapure.com (AlzChem). Doses : étiquettes, lues sur
// nos fiches au rendu (lib/calculs-guide), comme les produits en stock et leurs prix.
export const creatineMonohydrateLaquelleChoisir: BlogArticle = {
  slug: 'creatine-monohydrate-laquelle-choisir',
  title: 'Créatine monohydrate : laquelle choisir ?',
  metaTitle: 'Créatine monohydrate : laquelle choisir (Creapure, gélules)',
  metaDescription:
    'Monohydrate, micronisée, Creapure, poudre ou gélules : ce qui compte vraiment pour choisir sa créatine, et nos créatines en stock à Coignières.',
  excerpt: 'La créatine monohydrate est la forme de créatine la plus simple et la plus étudiée.',
  excerptSuite:
    'Pour bien la choisir, trois questions suffisent : est-ce de la monohydrate pure, combien de créatine par dose, et sous quelle forme tu la prendras tous les jours.',
  datePublished: '2026-12-26',
  dateModified: '2026-12-26',
  calculs: 'creatine',
  sections: [
    {
      h2: "C'est quoi, la créatine monohydrate ?",
      blocks: [
        {
          type: 'p',
          text: "Une molécule de créatine liée à une molécule d'eau, vendue en poudre blanche, presque sans goût. La créatine augmente la performance physique lors d'exercices brefs et intenses répétés ; l'effet bénéfique est obtenu par la consommation journalière de 3 g de créatine.",
        },
      ],
    },
    {
      h2: 'Ce qui compte vraiment',
      blocks: [
        {
          type: 'steps',
          items: [
            '**Un seul ingrédient** : « créatine monohydrate », sans sucre ni arôme si tu veux la mélanger partout.',
            '**La quantité par dose** : {{calcul:doses}}Regarde la dose du fabricant, pas la taille de la cuillère.',
            "**Micronisée ou non** : micronisée = poudre plus fine, qui se mélange plus facilement. Ça change le confort, pas l'effet.",
            "**Le nombre de doses par pot** : c'est lui qui donne le vrai prix (prix du pot ÷ nombre de doses).",
          ],
        },
      ],
    },
    {
      h2: "Creapure, c'est mieux ?",
      blocks: [
        {
          type: 'p',
          text: "Creapure est une marque de créatine monohydrate fabriquée en Allemagne par AlzChem. C'est un gage de pureté contrôlée, mais pas une autre molécule : une créatine monohydrate pure d'une autre origine apporte la même créatine. Pour savoir si une créatine est Creapure, cherche le logo sur le pot.{{si:pures}} Les nôtres sont des créatines monohydrates pures et micronisées, sans ce label.{{fin}}",
        },
      ],
    },
    {
      h2: 'Poudre ou gélules ?',
      blocks: [
        {
          type: 'list',
          items: [
            "**Poudre** : la dose quotidienne en une mesure, la moins chère par dose, à mélanger dans l'eau, la whey ou le shaker du matin.",
            "**Gélules** : pratique en déplacement, mais il en faut souvent plusieurs pour atteindre la dose du jour, et le prix par dose est plus élevé. Regarde la quantité de créatine par gélule sur l'étiquette.",
            "{{si:poudre}}Chez nous, aujourd'hui, la créatine se vend en poudre.{{fin}}",
          ],
        },
      ],
    },
    {
      h2: 'Et la créatine aromatisée ?',
      blocks: [
        {
          type: 'p',
          text: "Pratique si tu la prends seule dans l'eau. Regarde alors la part de créatine dans la dose : avec les arômes et les ajouts, une mesure plus lourde peut contenir autant de créatine qu'une petite mesure de pure.",
        },
      ],
    },
    {
      h2: 'Nos créatines en stock',
      blocks: [
        { type: 'calcul', id: 'stock' },
        { type: 'note', text: '{{si:stock}}Prix du jour. Voir aussi nos [packs](/packs).{{fin}}' },
        { type: 'cartes' },
      ],
    },
  ],
  faq: [
    {
      q: 'Combien de créatine par jour ?',
      a: "L'effet sur la performance est obtenu dès 3 g par jour ; suis le mode d'emploi du fabricant de ta créatine.",
    },
    {
      q: 'Faut-il une phase de charge ?',
      a: "Non, ce n'est pas nécessaire : une dose quotidienne régulière suffit. Le moment de la prise : voir notre guide [avant ou après la séance](/blog/creatine-avant-ou-apres-seance).",
    },
    {
      q: 'Monohydrate ou autre forme (HCl, citrate) ?',
      a: 'La monohydrate est la forme de référence ; les autres coûtent souvent plus cher sans avantage prouvé.',
    },
    { q: 'Ça se garde combien de temps ?', a: 'Regarde la date sur le pot ; garde-le bien fermé et au sec.' },
    { q: 'Les femmes peuvent en prendre ?', a: 'Oui : voir notre [guide dédié](/blog/creatine-pour-les-femmes).' },
  ],
  products: [],
  categories: [{ slug: 'creatine', label: 'Créatine' }],
  related: ['creatine-avant-ou-apres-seance', 'creatine-pour-les-femmes', 'complements-debutant-musculation'],
}
