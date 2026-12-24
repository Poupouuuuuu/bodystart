import type { BlogArticle } from '@/lib/blog'

// Texte de Digital relu par Gestion (22/12/2026). Valeurs des étiquettes :
// Metabolic Mass saveur Chocolat, Game Changer tableau générique, Mutant Mass
// pour 280 g. Prix, doses et phrases « le moins cher » : calculés au rendu
// (lib/blog-produits). Critical Mass absente du tableau : décision de Gestion.
export const gainerPriseDeMasseCommentChoisir: BlogArticle = {
  slug: 'gainer-prise-de-masse-comment-choisir',
  title: 'Gainer pour la prise de masse : pour qui, lequel, combien',
  metaTitle: 'Gainer prise de masse : lequel choisir, comment le prendre',
  metaDescription:
    'Gainer : pour qui, combien de calories, et nos 3 gainers comparés au prix par dose. Conseils au comptoir et retrait immédiat à Coignières.',
  excerpt:
    "Un gainer, c'est une poudre de protéines et de glucides qui apporte 600 à 1 100 kcal par dose. Il sert à une seule chose : t'aider à manger assez quand tu n'y arrives pas avec tes repas.",
  excerptSuite: "Si tu prends du gras facilement, il ne t'est pas utile : une whey suffit.",
  datePublished: '2026-07-17',
  dateModified: '2026-12-23',
  sections: [
    {
      h2: "Un gainer, c'est quoi ?",
      blocks: [
        { type: 'p', text: "C'est un shaker de calories. Les gainers qu'on vend contiennent 2 à 3,6 fois plus de glucides que de protéines :" },
        {
          type: 'table',
          serre: true,
          headers: ['Gainer', 'Dose', 'Calories', 'Protéines', 'Glucides (dont sucres)'],
          rows: [
            ['Metabolic Mass, DY Nutrition', '150 g', '592 kcal', '42 g', '99 g (7,5 g)'],
            ['Game Changer Mass, DY Nutrition', '150 g', '599 kcal', '48 g', '96 g (9,9 g)'],
            ['Mutant Mass, Mutant', '280 g', '1 100 kcal', '56 g', '204 g (18 g)'],
          ],
        },
        { type: 'note', text: 'Valeurs des étiquettes des fabricants (Metabolic Mass : saveur Chocolat ; Game Changer : tableau générique ; Mutant Mass : pour 280 g).' },
        {
          type: 'p',
          text: "Les protéines contribuent à augmenter et à maintenir la masse musculaire. Le reste du travail, c'est ton entraînement et ton total de calories sur la journée.",
        },
      ],
    },
    {
      h2: "Le gainer, c'est pour qui ?",
      blocks: [
        {
          type: 'list',
          items: [
            "**Oui** si tu manges déjà 3 repas, que tu t'entraînes, et que ta balance ne bouge pas : petit appétit, journées chargées, métabolisme rapide.",
            '**Non** si tu prends du gras facilement ou si tu manges déjà à ta faim : une whey pour compléter tes protéines suffit (voir [Whey ou isolate](/blog/whey-ou-isolate-quelle-difference)).',
            "**Jamais à la place d'un repas** : c'est un ajout entre les repas.",
          ],
        },
        { type: 'p', text: 'Notre conseil au comptoir : commence par une demi-dose.' },
      ],
    },
    {
      h2: 'Lequel choisir : nos 3 gainers comparés',
      blocks: [
        {
          type: 'comparatif',
          id: 'gainers',
          headers: ['Gainer', 'Format', 'Prix', 'Doses', 'Prix par dose', 'Prix pour 1\u00a0000\u00a0kcal'],
          pour: 1000,
          produits: [
            { handle: 'metabolic-mass-gainer-6-kg', nom: 'Metabolic Mass', format: '6 kg', doses: { nombre: 40 }, apport: 592 },
            { handle: 'game-changer-mass-gainer-3-kg', nom: 'Game Changer Mass', format: '3 kg', doses: { nombre: 20 }, apport: 599 },
            { handle: 'mutant-mass', nom: 'Mutant Mass', doses: { grammes: 280 }, apport: 1100 },
          ],
        },
        { type: 'note', text: "Prix du jour. Doses : nombre écrit sur l'étiquette (DY Nutrition) ou format divisé par 280 g (Mutant Mass)." },
        { type: 'p', text: 'Comment lire ce tableau :' },
        {
          type: 'list',
          items: [
            '**Tu veux le plus de protéines pour tes calories** : Game Changer Mass (48 g pour 599 kcal, soit 80 g pour 1 000 kcal ; Metabolic Mass 71 g, Mutant Mass 51 g).',
            "**Tu veux le plus de calories par shaker** : Mutant Mass (1 100 kcal pour 280 g).{{moinscher:gainers:reference:mutant-mass}} C'est aussi le moins cher pour 1 000 kcal en 6,8 kg.{{fin}}",
            '{{moinscher:gainers:dose:metabolic-mass-gainer-6-kg}}**Tu veux le meilleur prix par dose** : Metabolic Mass, avec 3,7 g de créatine par dose (étiquette DY Nutrition). Si tu prends déjà de la créatine à côté, tiens-en compte.{{fin}}',
            '**Tu débutes et tu veux tester** : Mutant Mass en 2,27 kg ou Game Changer en 3 kg.',
          ],
        },
        {
          type: 'p',
          text: 'Les trois contiennent du lait. Le Mutant Mass contient aussi du soja (étiquettes des fabricants). Tout le rayon est dans la catégorie [Gainers](/categories/gainers).',
        },
      ],
    },
    {
      h2: 'Comment le prendre',
      blocks: [
        {
          type: 'steps',
          items: [
            '**Commence par une demi-dose par jour**, entre deux repas ou après la séance.',
            '**Pèse-toi une fois par semaine, le matin à jeun.** Si la balance ne bouge pas en 2 semaines, passe à une dose entière.',
            '**Si ton tour de taille monte plus vite que tes charges**, reviens à la demi-dose.',
            "**Mélange dans de l'eau ou du lait**, au shaker.",
            '**Ton total de protéines de la journée compte plus que le gainer seul** : voir [Combien de protéines par jour](/blog/combien-de-proteines-par-jour).',
          ],
        },
      ],
    },
    {
      h2: 'Gainer ou whey + glucides ?',
      blocks: [
        {
          type: 'list',
          items: [
            "**Gainer** : tout est dosé dans un seul produit. C'est le plus simple.",
            "**Whey + glucides à part** : tu choisis toi-même la quantité de chaque. Par exemple, une [whey](/categories/proteines) et de la [crème de riz](/blog/creme-de-riz-musculation) ou des flocons d'avoine dans le même shaker.",
            "**Notre avis au comptoir** : le gainer si tu n'as ni le temps ni l'envie de doser, whey + glucides si tu veux ajuster au gramme près.",
          ],
        },
        {
          type: 'p',
          text: "L'organisation complète d'une prise de masse est détaillée dans [Prise de masse : compléments et organisation](/blog/prise-de-masse-complements-et-organisation).",
        },
      ],
    },
  ],
  faq: [
    {
      q: 'Le gainer fait-il prendre du muscle ou du gras ?',
      a: "Il apporte des calories. Avec un entraînement de musculation et un surplus mesuré, tu prends du poids, muscle compris. Si tu en prends trop ou si tu n'en as pas besoin, tu prends surtout du gras.",
    },
    {
      q: 'Combien de calories doit avoir un bon gainer ?',
      a: 'Ça dépend du trou à combler dans ta journée. Nos gainers vont de 592 kcal (Metabolic Mass, 150 g) à 1 100 kcal (Mutant Mass, 280 g) par dose. Une demi-dose donne 300 à 550 kcal.',
    },
    {
      q: 'Quand prendre son gainer ?',
      a: "Entre deux repas ou après la séance, au moment où c'est le plus simple pour toi. L'heure compte moins que le total de la journée.",
    },
    {
      q: 'Gainer ou whey pour prendre de la masse ?',
      a: "Le gainer si tu n'arrives pas à manger assez. La whey si tu manges déjà assez et veux seulement compléter tes protéines.",
    },
    {
      q: 'Un gainer contient-il du lactose ?',
      a: "Nos trois gainers contiennent du lait (étiquettes des fabricants). Si tu digères mal le lactose, demande-nous au comptoir : on regarde l'étiquette avec toi.",
    },
    {
      q: 'Où acheter un gainer près de Coignières ?',
      a: 'Dans notre boutique, au 8 rue du Pont des Landes à Coignières, du lundi au samedi de 11 h à 19 h. Tu peux aussi commander en ligne et retirer tout de suite en boutique.',
    },
  ],
  products: [
    { handle: 'metabolic-mass-gainer-6-kg', label: 'Metabolic Mass (DY Nutrition)' },
    { handle: 'game-changer-mass-gainer-3-kg', label: 'Game Changer Mass (DY Nutrition)' },
    { handle: 'mutant-mass', label: 'Mutant Mass (Mutant)' },
  ],
  categories: [
    { slug: 'gainers', label: 'Gainers' },
    { slug: 'proteines', label: 'Protéines' },
  ],
  related: ['creme-de-riz-musculation', 'prise-de-masse-complements-et-organisation', 'combien-de-proteines-par-jour'],
}
