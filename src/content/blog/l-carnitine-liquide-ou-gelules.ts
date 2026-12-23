import type { BlogArticle } from '@/lib/blog'

// Texte de Digital relu par Gestion (23/12/2026), puis corrigé pour les
// allégations de santé. La L-carnitine n'en a AUCUNE d'autorisée dans l'UE :
// ne rien écrire sur son rôle dans le corps (graisses, énergie) ni sur le poids.
// Seule allégation du texte : la vitamine C de la DY XL. Prix au rendu.
// 2 000 mg par jour : notre conseil, aucun texte officiel relu (Digital, 23/12/2026).
// Applied : la marque affiche un label, pas des tests lot par lot.
export const lCarnitineLiquideOuGelules: BlogArticle = {
  slug: 'l-carnitine-liquide-ou-gelules',
  title: 'L-carnitine : liquide ou gélules, comment la prendre',
  metaTitle: 'L-carnitine : liquide ou gélules, dose et moment de prise',
  metaDescription:
    "L-carnitine liquide ou en gélules : ce qu'elle est, ce qu'on peut en attendre, la bonne dose et quand la prendre. Nos 2 carnitines comparées.",
  excerpt:
    "La L-carnitine est une molécule que ton corps fabrique lui-même et qu'on trouve surtout dans la viande. En complément, elle existe en liquide ou en gélules ; on la prend en général avant la séance, et on te conseille de ne pas dépasser 2 000 mg de carnitine par jour.",
  excerptSuite: 'On ne peut lui prêter aucun effet sur le poids.',
  datePublished: '2026-12-23',
  dateModified: '2026-12-23',
  sections: [
    {
      h2: "La L-carnitine, c'est quoi ?",
      blocks: [
        {
          type: 'p',
          text: 'Ton corps la fabrique à partir de deux acides aminés, la lysine et la méthionine, et tu en trouves dans la viande rouge, le poisson et les produits laitiers.',
        },
        {
          type: 'p',
          text: "En complément, elle est souvent sous forme de **L-carnitine L-tartrate** : la carnitine liée à l'acide tartrique, qui la stabilise. 1 500 mg de tartrate apportent environ 1 000 mg de carnitine.",
        },
      ],
    },
    {
      h2: "Ce qu'on peut en attendre, honnêtement",
      blocks: [
        {
          type: 'list',
          items: [
            "**On ne peut lui prêter aucun effet sur le poids.** Ce qui fait baisser la masse grasse, c'est le déficit calorique et l'entraînement. Notre guide [Comment faire une sèche](/blog/comment-faire-une-seche) explique comment s'y prendre.",
            "Aucune allégation de santé n'est autorisée en Europe pour la carnitine : c'est pour ça qu'on ne te promet rien à son sujet.",
            "Ceux qui en prennent l'utilisent surtout autour de l'entraînement, en complément d'une alimentation et d'un entraînement réglés. Si tu manges peu de viande, ton apport par l'alimentation est plus faible, mais ton corps en fabrique.",
            '{{enstock:pack-seche-parfaite}}Notre [Pack Sèche parfaite](/products/pack-seche-parfaite) réunit la protéine, la carnitine et le CLA à prix groupé.{{fin}}',
          ],
        },
      ],
    },
    {
      h2: 'Liquide ou gélules ?',
      blocks: [
        {
          type: 'table',
          serre: true,
          headers: ['', 'Liquid L-Carnitine XL, DY Nutrition', 'L-Carnitine 1500, Applied Nutrition'],
          rows: [
            ['Forme', 'liquide, flacon de 1 litre', 'gélules végétales, boîte de 120'],
            ['Dose conseillée', '20 ml par jour', '2 gélules par jour'],
            ['Carnitine par dose', 'environ 1 640 mg', 'environ 1 000 mg'],
            ['En plus', 'vitamine C, B5, B6 et chrome', "rien d'autre que la gélule végétale, sans arôme"],
            ['Saveurs', 'Mango, Sour Cherry, Pineapple', 'sans goût'],
          ],
        },
        {
          type: 'comparatif',
          id: 'carnitine',
          headers: ['L-carnitine', 'Format', 'Prix', 'Doses', 'Prix par dose'],
          produits: [
            { handle: 'liquid-l-carnitine-xl-1-litre', nom: 'Liquid L-Carnitine XL', format: '1 litre', doses: { nombre: 50 } },
            { handle: 'l-carnitine-1500-120-gelules', nom: 'L-Carnitine 1500', format: '120 gélules', doses: { nombre: 60 } },
          ],
        },
        { type: 'note', text: 'Prix du jour. Doses : 20 ml pour le liquide, 2 gélules pour la boîte.' },
        {
          type: 'list',
          items: [
            "**Liquide (DY XL)** : se boit pur ou dans un peu d'eau, aucun comprimé à avaler, et la vitamine C contribue à réduire la fatigue. L'étiquette indique 25 ml ; on conseille 20 ml pour rester sous 2 000 mg de carnitine par jour.",
            '**Gélules (Applied 1500)** : rien à doser, sans goût, faciles à emporter. La marque annonce le label « Tested for Athletes ». Si tu es un sportif contrôlé, vérifie le numéro de lot auprès de la marque avant d\'en prendre.',
          ],
        },
      ],
    },
    {
      h2: 'Quand la prendre et combien',
      blocks: [
        {
          type: 'list',
          items: [
            "**Moment** : environ 30 minutes avant la séance les jours d'entraînement ; le matin les jours de repos.",
            "**Dose** : celle de la fiche. On te conseille de ne pas dépasser **2 000 mg de carnitine par jour**, et jamais plus que la dose indiquée sur l'étiquette.",
            "**Durée** : en cure de quelques semaines, en même temps qu'une alimentation et un entraînement adaptés.",
          ],
        },
        {
          type: 'p',
          text: "À savoir : demande l'avis d'un professionnel de santé si tu suis un traitement, si tu as moins de 18 ans, si tu es enceinte ou si tu allaites. La DY XL est déconseillée si tu suis un traitement médicamenteux ; selon le parfum, elle contient un colorant (jaune orangé S ou ponceau 4R) qui peut avoir des effets indésirables sur l'activité et l'attention chez les enfants.",
        },
        {
          type: 'p',
          text: "Ne dépasse pas la dose journalière indiquée et garde le produit hors de portée des jeunes enfants. Un complément ne remplace pas une alimentation variée et équilibrée ni un mode de vie sain.",
        },
      ],
    },
  ],
  faq: [
    {
      q: 'La L-carnitine fait-elle maigrir ?',
      a: "On ne peut pas le dire : aucune allégation de perte de poids n'est autorisée pour la carnitine en Europe. Ce qui fait la différence, c'est ton alimentation et ton entraînement.",
    },
    {
      q: 'Carnitine liquide ou gélules : laquelle est la meilleure ?',
      a: 'La carnitine est la même. Le liquide se boit sans comprimé et la DY XL ajoute de la vitamine C ; les gélules Applied sont sans goût et simples à doser.',
    },
    {
      q: 'À quel moment prendre la L-carnitine ?',
      a: "Environ 30 minutes avant la séance les jours d'entraînement, le matin les autres jours.",
    },
    {
      q: 'Peut-on la prendre avec un brûleur ou une whey ?',
      a: 'Avec une whey, oui, sans souci. Avec un brûleur, regarde la composition des deux pour ne pas cumuler la carnitine : demande-nous conseil au comptoir.',
    },
    {
      q: 'Où en acheter près de Coignières ?',
      a: 'Les deux se trouvent dans notre boutique de Coignières (8 rue du Pont des Landes, du lundi au samedi de 11 h à 19 h), avec retrait immédiat de ta commande en ligne, ou en livraison partout en France.',
    },
  ],
  products: [
    { handle: 'liquid-l-carnitine-xl-1-litre', label: 'Liquid L-Carnitine XL (DY Nutrition)' },
    { handle: 'l-carnitine-1500-120-gelules', label: 'L-Carnitine 1500 (Applied Nutrition)' },
  ],
  categories: [{ slug: 'bruleurs', label: 'Brûleurs' }],
  related: ['comment-faire-une-seche', 'bruleurs-de-graisse-ca-marche'],
}
