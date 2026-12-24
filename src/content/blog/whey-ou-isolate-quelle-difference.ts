import type { BlogArticle } from '@/lib/blog'

// Texte de Digital relu par Gestion (22/12/2026). Valeurs des étiquettes,
// reprises sur nos fiches. « Le plus pur » vaut pour notre rayon seulement,
// d'après les listes d'ingrédients. Rupture et retour : lib/blog-produits.
export const wheyOuIsolateQuelleDifference: BlogArticle = {
  slug: 'whey-ou-isolate-quelle-difference',
  title: 'Whey ou isolate : quelle différence et laquelle choisir ?',
  metaTitle: 'Whey ou isolate : la différence, laquelle choisir',
  metaDescription:
    'Isolate = whey filtrée plus finement : plus de protéines, presque pas de lactose. Nos 5 protéines « iso » comparées par dose, et comment choisir.',
  excerpt:
    "L'isolate, c'est une whey filtrée plus finement : environ 80 à 90 % de protéines et presque plus de lactose, contre 70 à 80 % pour une whey concentrée.",
  excerptSuite: 'Tu digères bien le lait et tu débutes : une whey concentrée suffit. Ventre sensible, sèche ou calories comptées : prends une isolate.',
  datePublished: '2026-06-12',
  dateModified: '2026-12-23',
  sections: [
    {
      h2: 'La différence en une phrase',
      blocks: [
        {
          type: 'p',
          text: "Même matière première, filtrée plus ou moins loin. Le lactosérum (la partie liquide du lait) passe une première filtration : c'est la **whey concentrée**. Une filtration de plus retire l'essentiel du lactose et des graisses : c'est l'**isolate**. Aucune n'est « meilleure » : c'est le même ingrédient, plus ou moins raffiné.",
        },
        {
          type: 'table',
          serre: true,
          headers: ['Critère', 'Whey concentrée', 'Isolate'],
          rows: [
            ['Protéines', '70 à 80 %', '80 à 90 %'],
            ['Lactose', 'Un peu', 'Presque pas'],
            ['Glucides et graisses par dose', 'Un peu plus', 'Très peu'],
            ['Prix au kilo', 'Plus bas', 'Plus haut'],
            ['Pour qui', 'Débuter, prise de masse', 'Sèche, ventre sensible, calories comptées'],
          ],
        },
      ],
    },
    {
      h2: 'Nos isolates en rayon, comparées',
      blocks: [
        {
          type: 'p',
          text: "Attention aux noms : sur le marché, « iso » ne veut pas toujours dire 100 % isolat. On te dit ce qu'il y a vraiment dans chaque pot.",
        },
        {
          type: 'table',
          serre: true,
          headers: ['Produit', "Ce qu'il y a dedans", 'Protéines par dose', 'Pour 100 g'],
          rows: [
            ['[Isolate Zero, PER4M](/products/isolate-zero-per4m-whey-isolate)', '100 % isolat de whey', '26 à 27 g pour 30 g, selon la saveur', '86 à 89 g'],
            ['[Iso Zero 100% Whey, Eric Favre](/products/iso-zero-100-whey)', '65 % isolat, 32 % concentré', '25,5 g pour 30 g (Vanille)', '85 g'],
            [
              '[ShadoWhey Isolate, DY Nutrition](/products/shadowhey-isolate-whey-isolate-2-kg)',
              'Isolat, isolat hydrolysé, un peu de concentré',
              '25 g pour 30 g (Chocolate)',
              '83 g',
            ],
            ['[Sub Zero, Corgenic](/products/sub-zero-corgenic-1-kg)', '65 % isolat, 27 % concentré, glutamine ajoutée', '22 g pour 27 g (vanille)', '81 g'],
            [
              '[Native Iso Blend, Nutrimuscle](/products/native-iso-blend)',
              'Isolat de whey + isolat de protéines de lait (caséine), à parts égales',
              '23,9 g pour 30 g (Chocolat)',
              '80 g',
            ],
          ],
        },
        {
          type: 'note',
          text: 'Valeurs des étiquettes des fabricants.{{epuise:shadowhey-isolate-whey-isolate-2-kg}} La ShadoWhey Isolate est en rupture : sur sa fiche, laisse ton e-mail, on te prévient si elle revient.{{fin}}',
        },
        { type: 'p', text: 'Comment lire ce tableau :' },
        {
          type: 'list',
          items: [
            "**Le plus pur** : l'Isolate Zero PER4M, la seule de ce tableau en 100 % isolat.",
            "**Après la séance, presque sans sucre** : l'Iso Zero (0,7 g de sucres par dose).",
            '**Une partie lente** : la Native Iso Blend, la seule avec de la caséine, qui se digère plus lentement. Pour une collation ou le soir.',
          ],
        },
        { type: 'p', text: 'Prix et parfums en stock : [notre rayon whey isolate](/categories/whey-isolate).' },
      ],
    },
    {
      h2: "L'isolate passe mieux si tu digères mal le lactose ?",
      blocks: [
        { type: 'p', text: 'Le plus souvent, oui : la filtration retire presque tout le lactose. Deux limites :' },
        {
          type: 'list',
          items: [
            "« presque sans lactose » ne veut pas dire zéro : lis l'étiquette ;",
            "intolérance au lactose et allergie aux protéines de lait, ce n'est pas pareil. En cas d'allergie, aucune whey ne convient, isolate comprise.",
          ],
        },
      ],
    },
    {
      h2: "Pourquoi l'isolate coûte plus cher",
      blocks: [
        {
          type: 'p',
          text: 'Une filtration en plus, et plus de lait pour obtenir le même poids de poudre. Pour comparer deux pots, ramène le prix à la dose de protéines, pas au prix du pot : les formats vont de 900 g à 2 kg selon les marques.',
        },
      ],
    },
    {
      h2: 'Laquelle choisir, en 3 questions',
      blocks: [
        {
          type: 'steps',
          items: [
            '**Ton ventre** : ballonné après un shaker de whey classique ? Passe à une isolate.',
            "**Ton objectif** : sèche ou calories comptées ? L'isolate te donne plus de protéines pour moins de calories.",
            '**Ton budget** : tu digères bien le lait ? Une whey concentrée fait le travail pour moins cher (voir [Quelle whey choisir quand on débute](/blog/quelle-whey-choisir-debutant)).',
          ],
        },
        {
          type: 'p',
          text: 'Côté dose : vise 1,6 à 2,2 g de protéines par kilo de poids de corps et par jour, repas compris. Les protéines contribuent à augmenter et à maintenir la masse musculaire. Adapte à toi, et viens en parler au comptoir.',
        },
      ],
    },
  ],
  faq: [
    {
      q: "Une isolate fait-elle plus de muscle qu'une whey ?",
      a: "Non. À protéines égales, c'est ton total de la journée et ton entraînement qui comptent. L'isolate apporte juste plus de protéines et moins du reste par dose.",
    },
    {
      q: "Iso Zero, c'est une isolate ?",
      a: "Pas une isolate pure : l'étiquette donne environ 65 % d'isolat et 32 % de concentré (Vanille). Elle reste riche en protéines, 85 g pour 100 g, avec 0,7 g de sucres par dose de 30 g.",
    },
    {
      q: 'Isolate ou native ?',
      a: "Ce sont deux choses différentes. « Isolate » parle du niveau de filtration ; « native » parle de l'origine : filtrée directement à partir du lait, sans passer par le fromage. Voir [Whey française : laquelle choisir](/blog/whey-francaise-laquelle-choisir).",
    },
    {
      q: 'Où trouver une isolate près de Coignières ?',
      a: 'À la boutique BodyStart Nutrition, 8 Rue du Pont des Landes à Coignières (78), du lundi au samedi de 11 h à 19 h. Retrait immédiat quand le produit est en stock, ou livraison partout en France.',
    },
  ],
  products: [
    { handle: 'isolate-zero-per4m-whey-isolate', label: 'Isolate Zero (PER4M)' },
    { handle: 'iso-zero-100-whey', label: 'Iso Zero 100% Whey (Eric Favre)' },
    { handle: 'shadowhey-isolate-whey-isolate-2-kg', label: 'ShadoWhey Isolate (DY Nutrition)' },
    { handle: 'sub-zero-corgenic-1-kg', label: 'Sub Zero (Corgenic)' },
    { handle: 'native-iso-blend', label: 'Native Iso Blend (Nutrimuscle)' },
  ],
  categories: [
    { slug: 'whey-isolate', label: 'Whey isolate' },
    { slug: 'proteines', label: 'Protéines' },
  ],
  related: ['clear-whey-c-est-quoi', 'whey-francaise-laquelle-choisir', 'quand-prendre-sa-whey', 'combien-de-proteines-par-jour'],
}
