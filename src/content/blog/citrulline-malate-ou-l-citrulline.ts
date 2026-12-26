import type { BlogArticle } from '@/lib/blog'

// Texte de Digital relu par Gestion (26/12/2026). Aucune allégation autorisée pour la
// citrulline (registre européen) : on décrit la composition, jamais un effet. Doses :
// étiquettes, reprises sur nos fiches. Produits en stock calculés (lib/calculs-guide).
export const citrullineMalateOuLCitrulline: BlogArticle = {
  slug: 'citrulline-malate-ou-l-citrulline',
  title: 'Citrulline malate ou L-citrulline : quelle différence ?',
  metaTitle: 'Citrulline malate ou L-citrulline : quelle différence',
  metaDescription:
    "Malate ou pure, poudre ou gélules : ce que contient vraiment ta dose de citrulline, comment comparer et ce qu'on conseille au comptoir à Coignières.",
  excerpt:
    'La citrulline est un acide aminé que beaucoup de sportifs ajoutent avant la séance. On la trouve sous deux formes : la L-citrulline pure et la citrulline malate.',
  excerptSuite: 'La différence tient à une chose : combien de citrulline tu avales vraiment par dose.',
  datePublished: '2026-12-26',
  dateModified: '2026-12-26',
  calculs: 'citrulline',
  sections: [
    {
      h2: 'Les deux formes',
      blocks: [
        {
          type: 'list',
          items: [
            '**L-citrulline** : 100 % citrulline. Une dose de 5 g de poudre = 5 g de citrulline (étiquette de notre L-Citrulline en poudre).',
            "**Citrulline malate** : citrulline liée à de l'acide malique, en ratio 1:1 ou 2:1. En 2:1, environ deux tiers de la poudre sont de la citrulline ; en 1:1, un peu plus de la moitié.",
          ],
        },
      ],
    },
    {
      h2: 'Comment comparer',
      blocks: [
        {
          type: 'p',
          text: "Regarde sur l'étiquette la quantité de citrulline (pas de citrulline malate) par dose. À poids égal, la L-citrulline en apporte le plus. C'est pour ça qu'au comptoir on conseille la L-citrulline pure.",
        },
      ],
    },
    {
      h2: 'Poudre ou gélules ?',
      blocks: [
        {
          type: 'p',
          text: 'En gélules, la dose est plus petite (1 500 mg de L-citrulline pour 2 gélules sur notre référence) : pratique, mais il faut plusieurs gélules pour une dose de poudre.',
        },
      ],
    },
    {
      h2: 'Quand la prendre ?',
      blocks: [
        { type: 'p', text: "Les fabricants indiquent le plus souvent une prise avant l'entraînement : suis le mode d'emploi de ton produit." },
      ],
    },
    {
      h2: 'Avec quoi ?',
      blocks: [
        {
          type: 'p',
          text: "Elle se mélange à l'eau ou à ton pré-workout. Si ton pré-workout en contient déjà, additionne les doses avant d'en rajouter.",
        },
      ],
    },
    {
      h2: 'Citrulline en stock',
      blocks: [{ type: 'calcul', id: 'stock' }, { type: 'cartes' }],
    },
  ],
  faq: [
    {
      q: 'Citrulline ou arginine ?',
      a: "Deux acides aminés différents ; la citrulline est la plus utilisée dans les pré-workouts aujourd'hui. Demande conseil au comptoir.",
    },
    { q: 'Combien en prendre ?', a: "Suis la dose du fabricant indiquée sur l'étiquette." },
    {
      q: 'Elle contient de la caféine ?',
      a: "Non, la citrulline seule n'est pas un stimulant ; vérifie si ton mélange en ajoute.",
    },
    {
      q: 'Je peux la prendre les jours de repos ?',
      a: "Elle se prend surtout autour de la séance ; suis le mode d'emploi.",
    },
  ],
  products: [],
  categories: [
    { slug: 'acides-amines', label: 'Acides aminés' },
    { slug: 'pre-workout', label: 'Pré-workout' },
  ],
  related: ['pre-workout-avec-ou-sans-cafeine', 'eaa-ou-bcaa-lequel-prendre'],
}
