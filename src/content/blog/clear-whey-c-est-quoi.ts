import type { BlogArticle } from '@/lib/blog'

// Texte de Digital relu par Gestion (23/12/2026), puis corrigé pour les
// allégations de santé (rien sur la récupération ni sur l'effet de la leucine).
// Valeurs, doses et allergènes des étiquettes des fabricants. Prix au rendu.
export const clearWheyCEstQuoi: BlogArticle = {
  slug: 'clear-whey-c-est-quoi',
  title: 'Clear whey : la protéine qui se boit comme un jus',
  metaTitle: "Clear whey : c'est quoi, pour qui, laquelle choisir",
  metaDescription:
    'La clear whey se boit comme un jus : environ 26 g de protéines pour 30 g, presque pas de sucre. Nos 2 boissons protéinées claires comparées, à Coignières.',
  excerpt:
    'La clear whey est un isolat de whey, parfois associé à du collagène, traité pour donner une boisson claire et fruitée, sans goût de lait : on la boit comme un jus, avec environ 26 g de protéines pour 30 g et presque pas de sucre.',
  excerptSuite: "Elle sert à la même chose qu'une whey classique ; ce qui change, c'est la texture et le goût.",
  datePublished: '2026-12-23',
  dateModified: '2026-12-23',
  sections: [
    {
      h2: "La clear whey, c'est quoi ?",
      blocks: [
        {
          type: 'p',
          text: "Une whey classique donne un shake opaque et crémeux. La clear whey part d'un isolat de whey acidifié : mélangée à l'eau froide, elle donne une boisson transparente, légère, au goût de fruit. Pas de texture lactée, pas d'arrière-goût de lait.",
        },
        { type: 'p', text: "Ce qu'apporte une dose (étiquettes des fabricants) :" },
        {
          type: 'table',
          serre: true,
          headers: ['', 'Clear Whey Isolate, Allnutrition', 'Clear Fusion, Eric Favre'],
          rows: [
            ['Dose', '30 g', '24 g'],
            ['Protéines', '26 g', '20 g'],
            ['Sucres', '0,7 g', 'moins de 1 g'],
            ['Lipides', 'moins de 0,2 g', '0 g'],
            ['Base', 'isolat de whey (93 % de la poudre)', "14 g de collagène bovin hydrolysé et 7,6 g d'isolat de whey"],
            ['Saveurs', 'Cherry, Orange, Pineapple, Watermelon, Tropical', 'Fruits Rouges, Passion'],
          ],
        },
        { type: 'p', text: 'Les protéines contribuent à augmenter et à maintenir la masse musculaire.' },
      ],
    },
    {
      h2: 'Clear whey ou whey classique ?',
      blocks: [
        {
          type: 'list',
          items: [
            '**Même rôle** : compléter tes apports en protéines, après la séance ou dans la journée.',
            "**Clear whey** : se boit comme un jus, idéale si tu n'aimes pas les shakers laiteux ou quand il fait chaud. Elle mousse au shaker : laisse reposer 1 à 3 minutes.",
            '**Whey classique** : plus de choix de saveurs gourmandes (chocolat, vanille, cookie) et un prix par dose en général plus bas. Notre guide [Whey ou isolate : quelle différence ?](/blog/whey-ou-isolate-quelle-difference) compare celles du rayon.',
          ],
        },
      ],
    },
    {
      h2: 'Nos 2 protéines claires : laquelle choisir ?',
      blocks: [
        {
          type: 'comparatif',
          id: 'clear',
          headers: ['Protéine claire', 'Format', 'Prix', 'Doses', 'Prix par dose'],
          produits: [
            { handle: 'clear-whey-isolate-500-g', nom: 'Clear Whey Isolate', format: '500 g', doses: { nombre: 16 } },
            { handle: 'clear-fusion-proteine-claire-amp-collagene', nom: 'Clear Fusion', format: '500 g', doses: { nombre: 20 } },
          ],
        },
        { type: 'note', text: 'Prix du jour. Les saveurs en stock sont sur chaque fiche. Une dose fait 30 g pour la première, 24 g pour la seconde.' },
        {
          type: 'list',
          items: [
            '**Clear Whey Isolate (Allnutrition)** : 26 g de protéines par dose de 30 g, toutes issues de la whey. Cinq saveurs fruitées ; la plus vendue chez nous est Watermelon.',
            "**Clear Fusion (Eric Favre)** : 20 g de protéines par dose de 24 g, avec 14 g de collagène hydrolysé, 7,6 g d'isolat de whey et 87 mg d'acide hyaluronique. Le collagène compte dans les grammes de protéines, mais il contient peu de leucine. À choisir si tu veux une clear qui associe whey et collagène ; elle est encore meilleure à l'eau gazeuse.",
          ],
        },
      ],
    },
    {
      h2: 'Comment la prendre',
      blocks: [
        {
          type: 'list',
          items: [
            "**Allnutrition** : 30 g dans 250 à 300 ml d'eau froide, au shaker. Pas plus de 2 doses par jour.",
            "**Clear Fusion** : 24 g (2 mesures) dans 350 à 400 ml d'eau bien froide.",
            '**Quand** : après la séance ou entre deux repas. Combien de protéines viser par jour : notre guide [Combien de protéines par jour ?](/blog/combien-de-proteines-par-jour).',
          ],
        },
        {
          type: 'p',
          text: "À savoir : les deux contiennent du lait. Ne dépasse pas la dose journalière indiquée. Une clear whey ne remplace pas une alimentation variée et équilibrée ni un mode de vie sain. Garde-la hors de portée des jeunes enfants. Enceinte ou allaitante : demande un avis médical.",
        },
      ],
    },
  ],
  faq: [
    {
      q: "La clear whey apporte-t-elle autant de protéines qu'une whey classique ?",
      a: "Oui, si c'est un isolat de whey : c'est la même protéine de lait, seule la préparation change. Une clear à base de collagène, comme la Clear Fusion, apporte moins de leucine pour le même poids de protéines.",
    },
    {
      q: 'Pourquoi la clear whey mousse-t-elle ?',
      a: "C'est l'isolat de whey qui mousse au shaker. Laisse reposer 1 à 3 minutes : la mousse retombe et la boisson redevient claire.",
    },
    {
      q: "Peut-on la mélanger à l'eau gazeuse ?",
      a: "Oui, surtout la Clear Fusion. Mélange d'abord à l'eau plate, puis ajoute l'eau gazeuse, sinon ça déborde.",
    },
    {
      q: "Est-ce qu'il y a du sucre ?",
      a: 'Presque pas : moins de 1 g par dose. Le goût sucré vient du sucralose, un édulcorant.',
    },
    {
      q: 'Où en acheter près de Coignières ?',
      a: 'Les deux se trouvent dans notre boutique de Coignières (8 rue du Pont des Landes, du lundi au samedi de 11 h à 19 h), avec retrait immédiat de ta commande en ligne, ou en livraison partout en France.',
    },
  ],
  products: [
    { handle: 'clear-whey-isolate-500-g', label: 'Clear Whey Isolate (Allnutrition)' },
    { handle: 'clear-fusion-proteine-claire-amp-collagene', label: 'Clear Fusion (Eric Favre)' },
  ],
  categories: [
    { slug: 'clear-whey', label: 'Clear whey' },
    { slug: 'proteines', label: 'Protéines' },
  ],
  related: ['whey-ou-isolate-quelle-difference', 'combien-de-proteines-par-jour', 'quand-prendre-sa-whey'],
}
