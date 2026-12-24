import type { BlogArticle } from '@/lib/blog'

// Texte de Digital relu par Gestion (24/12/2026). Compositions et protéines des
// étiquettes, reprises sur nos fiches (relues le 24/12). Ne dit rien du lieu de
// fabrication de Nutrimuscle : c'est le sujet du guide whey française.
export const wheyNativeCEstQuoi: BlogArticle = {
  slug: 'whey-native-c-est-quoi',
  title: 'Whey native : ce que ça veut dire, et laquelle choisir',
  metaTitle: 'Whey native : ce que ça veut dire, laquelle choisir',
  metaDescription:
    'Whey native : une whey filtrée directement à partir du lait, sans passer par le fromage. Ce que le mot change, ce qu’il ne change pas, et laquelle choisir.',
  excerpt:
    'Une whey native est une protéine de lactosérum filtrée directement à partir du lait, sans passer par la fabrication du fromage. Le mot parle du procédé, pas de la quantité de protéines : une native peut être une concentrée ou un isolat.',
  excerptSuite: 'En boutique, on en a deux, toutes deux chez Nutrimuscle : la Protimuscle et la Native Iso Blend.',
  datePublished: '2026-12-24',
  dateModified: '2026-12-24',
  sections: [
    {
      h2: "D'où vient la whey, en temps normal ?",
      blocks: [
        {
          type: 'list',
          items: [
            'Quand on fait du fromage, le lait se sépare en deux : le caillé, qui devient le fromage, et un liquide, le lactosérum (le « petit-lait »).',
            'La plupart des wheys du marché sont faites à partir de ce lactosérum de fromagerie.',
            "**Native** veut dire qu'on prend un autre chemin : la protéine est filtrée directement dans le lait, avant toute fabrication de fromage.",
          ],
        },
      ],
    },
    {
      h2: "Comment on l'obtient",
      blocks: [
        {
          type: 'p',
          text: "Le lait passe dans des filtres très fins (microfiltration) qui séparent les protéines du reste. Chez Nutrimuscle, d'après la fiche technique de la Protimuscle, la microfiltration se fait après une pasteurisation courte.",
        },
        {
          type: 'p',
          text: "Les poudres Nutrimuscle qu'on vend sont aussi « non instantanéisées » (indiqué sur nos fiches) : elles ne reçoivent pas l'enrobage ajouté à certaines poudres pour qu'elles se dissolvent plus vite. Compte quelques secondes de plus au shaker.",
        },
      ],
    },
    {
      h2: 'Native, isolate, concentrée : trois mots qui ne parlent pas de la même chose',
      blocks: [
        {
          type: 'table',
          headers: ['Mot', "Ce qu'il décrit"],
          rows: [
            ['Native', 'Le point de départ : le lait, et non le petit-lait de fromagerie'],
            ['Concentrée', "Le niveau de filtration : en général jusqu'à 80 % de protéines"],
            ['Isolate (isolat)', 'Le niveau de filtration : plus filtrée, plus de protéines pour 100 g'],
          ],
        },
        {
          type: 'p',
          text: "Une whey peut donc être « native et isolate » à la fois. C'est le cas de l'isolat de whey contenu dans la Native Iso Blend. Pour la différence entre whey et isolate, voir notre guide [Whey ou isolate : quelle différence](/blog/whey-ou-isolate-quelle-difference).",
        },
      ],
    },
    {
      h2: 'Ce que le mot « native » ne te dit pas',
      blocks: [
        {
          type: 'list',
          items: [
            "**L'origine du lait et le pays de fabrication.** Pour ça, il faut lire l'étiquette de la marque ; notre guide [Whey française : laquelle choisir](/blog/whey-francaise-laquelle-choisir) explique les trois mentions à distinguer.",
            "**La quantité de protéines par dose.** Elle se lit sur l'étiquette, comme pour toute whey.",
          ],
        },
        {
          type: 'p',
          text: "Native ou non, une whey reste une source de protéines. Les protéines contribuent à l'augmentation et au maintien de la masse musculaire.",
        },
      ],
    },
    {
      h2: 'Laquelle choisir ?',
      blocks: [
        { type: 'p', text: 'On a deux protéines natives en rayon, toutes deux chez [Nutrimuscle](/marques/nutrimuscle).' },
        {
          type: 'p',
          text: "[Whey Native Protimuscle](/products/whey-native-protimuscle) : un mélange. 58 % d'isolat de protéines de lait, riche en caséine, et 35 % de whey native. 23,1 g de protéines par dose de 30 g en Chocolat. Le choix polyvalent : après la séance, au petit-déjeuner ou en collation. Plusieurs parfums, en 1 kg et 2,25 kg selon le stock.",
        },
        {
          type: 'p',
          text: "[Native Iso Blend](/products/native-iso-blend) : deux isolats natifs à parts égales, un isolat de whey et un isolat de protéines de lait. C'est la plus riche des deux : 79,7 g de protéines pour 100 g en Chocolat, soit 23,9 g par dose de 30 g. La recette contient de la lactase, une enzyme. À prendre si tu veux un maximum de protéines par dose. En 900 g et 1,8 kg.",
        },
        {
          type: 'p',
          text: 'Les deux associent une protéine dite rapide, la whey, et une protéine dite lente, la caséine. Si tu cherches une whey sans caséine, nos deux natives ne conviennent pas : regarde nos [whey isolate](/categories/whey-isolate).',
        },
      ],
    },
  ],
  faq: [
    {
      q: "Une whey native, c'est mieux qu'une whey classique ?",
      a: "Ce n'est pas une question de « mieux » : c'est un autre procédé. Les deux apportent des protéines. Choisis d'abord sur ce qui compte pour toi : la quantité de protéines par dose, le goût, ta digestion du lactose et le prix par portion.",
    },
    {
      q: "Native et isolate, c'est la même chose ?",
      a: "Non. « Native » décrit d'où vient la protéine, le lait ; « isolate » décrit à quel point elle est filtrée. Un produit peut être les deux.",
    },
    {
      q: 'Quelle whey native trouve-t-on en France ?',
      a: 'Chez nous, la Protimuscle et la Native Iso Blend de Nutrimuscle, en boutique à Coignières (78) et en ligne avec livraison partout en France. On ne classe pas les marques entre elles : on te montre les étiquettes au comptoir.',
    },
    {
      q: 'Peut-on la retirer en boutique ?',
      a: "Oui, gratuitement et tout de suite pour les produits en stock, aux heures d'ouverture.",
    },
  ],
  products: [
    { handle: 'whey-native-protimuscle', label: 'Whey Native Protimuscle (Nutrimuscle)' },
    { handle: 'native-iso-blend', label: 'Native Iso Blend (Nutrimuscle)' },
  ],
  categories: [
    { slug: 'whey-isolate', label: 'Whey isolate' },
    { slug: 'proteines', label: 'Protéines' },
  ],
  related: ['whey-francaise-laquelle-choisir', 'whey-ou-isolate-quelle-difference', 'quelle-whey-choisir-debutant'],
}
