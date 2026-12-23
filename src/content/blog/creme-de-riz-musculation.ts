import type { BlogArticle } from '@/lib/blog'

// Texte de Digital relu par Gestion (22/12/2026). Valeurs et portions des
// étiquettes des fabricants. Prix calculés au rendu (lib/blog-produits).
export const cremeDeRizMusculation: BlogArticle = {
  slug: 'creme-de-riz-musculation',
  title: 'Crème de riz en musculation : à quoi elle sert et comment la prendre',
  metaTitle: 'Crème de riz musculation : intérêt, dose, laquelle choisir',
  metaDescription:
    "La crème de riz, c'est 73 à 77 g de glucides pour 100 g, prête en 1 minute. Nos 3 crèmes de riz comparées au prix par portion, en stock à Coignières.",
  excerpt:
    "La crème de riz, c'est de la farine de riz précuite : elle se prépare en une minute avec de l'eau chaude ou du lait, et apporte 73 à 77 g de glucides pour 100 g, avec très peu de graisses.",
  excerptSuite: 'En musculation, elle sert à ajouter des glucides faciles à préparer, au petit-déjeuner ou autour de la séance.',
  datePublished: '2026-12-23',
  dateModified: '2026-12-23',
  sections: [
    {
      h2: "La crème de riz, c'est quoi ?",
      blocks: [
        {
          type: 'p',
          text: "C'est du riz réduit en farine fine, déjà cuit. Tu ajoutes un liquide chaud, tu mélanges, c'est prêt : une texture de porridge lisse. Les versions aromatisées ajoutent un arôme et un édulcorant (sucralose), sans sucre ajouté.",
        },
        { type: 'p', text: "Ce qu'elle apporte, pour 100 g (étiquettes des fabricants) :" },
        {
          type: 'table',
          headers: ['Crème de riz', 'Calories', 'Glucides (dont sucres)', 'Protéines', 'Lipides', 'Fibres', 'Sel'],
          rows: [
            ['Nutrimuscle, neutre (riz complet)', '364 kcal', '73,3 g (0,31 g)', '7,9 g', '3,5 g', '3,8 g', 'non indiqué'],
            ['Trained by JP, Chocolate Fudge', '340 kcal', '76,9 g (0,2 g)', '6,7 g', '0,6 g', 'non indiqué', '1,22 g'],
            ['PER4M, White Chocolate Hazelnut', '345 kcal', '77 g (0,2 g)', '6,6 g', '1,0 g', '1,6 g', '0 g'],
          ],
        },
        { type: 'p', text: 'Ce qui les distingue :' },
        {
          type: 'list',
          items: [
            "**Nutrimuscle** est faite de **riz complet** : c'est celle qui a le plus de fibres (3,8 g pour 100 g).",
            '**Trained by JP** est salée : 0,3 g de sel par mesure de 25 g.',
            "**PER4M** n'a pas de sel et vient en saveurs gourmandes.",
          ],
        },
      ],
    },
    {
      h2: 'Pourquoi en prendre en musculation ?',
      blocks: [
        {
          type: 'list',
          items: [
            "**C'est rapide** : une minute, sans cuisson, contrairement au riz.",
            "**C'est facile à doser** : une mesure, c'est un nombre de glucides précis, utile si tu comptes tes apports.",
            '**Ça se mélange** : avec une [whey](/categories/proteines) dans le même bol, tu as un petit-déjeuner glucides et protéines en 2 minutes.',
            "**C'est léger** : peu de graisses et, sauf la Nutrimuscle, peu de fibres.",
          ],
        },
        { type: 'p', text: "C'est un aliment, pas un produit miracle : elle ne remplace pas tes repas, elle t'aide à les compléter." },
      ],
    },
    {
      h2: 'Laquelle choisir : nos 3 crèmes de riz comparées',
      blocks: [
        {
          type: 'comparatif',
          id: 'riz',
          headers: ['Crème de riz', 'Format', 'Prix', "Portion de l'étiquette", 'Portions', 'Prix par portion', 'Prix pour 30 g de glucides'],
          pour: 30,
          produits: [
            { handle: 'creme-de-riz-bio', nom: 'Crème de riz Nutrimuscle', format: '1,7 kg', portion: '40 g', doses: { nombre: 42 }, apport: 29.3 },
            { handle: 'cream-of-rice-creme-de-riz-2-kg', nom: 'Cream of Rice Trained by JP', format: '2 kg', portion: '25 g', doses: { nombre: 80 }, apport: 19.3 },
            { handle: 'cream-of-rice-per4m-creme-de-riz-2-kg', nom: 'Cream of Rice PER4M', format: '2 kg', portion: '30 g', doses: { nombre: 66 }, apport: 23 },
          ],
        },
        { type: 'note', text: 'Prix du jour. Les saveurs en stock sont sur chaque fiche.' },
        { type: 'p', text: 'En résumé :' },
        {
          type: 'list',
          items: [
            '**Tu veux du riz complet, ou une version neutre pour cuisiner** : Nutrimuscle.',
            '{{moinscher:riz:reference:cream-of-rice-creme-de-riz-2-kg,cream-of-rice-per4m-creme-de-riz-2-kg}}**Tu veux le prix le plus bas pour tes glucides** : Trained by JP ou PER4M (voir la dernière colonne du tableau).{{fin}}',
            '**Tu surveilles ton sel** : évite la Trained by JP (1,22 g pour 100 g), prends la PER4M (0 g) ou la Nutrimuscle.',
          ],
        },
        { type: 'p', text: 'Le rayon complet est dans [Glucides](/categories/glucides).' },
      ],
    },
    {
      h2: 'Comment la préparer',
      blocks: [
        {
          type: 'steps',
          items: [
            '**Verse une portion** (25 à 40 g selon la marque) dans un bol.',
            "**Ajoute environ 3 fois son volume d'eau chaude ou de lait chaud**, puis mélange à la fourchette ou au fouet.",
            "**Laisse épaissir une minute.** Rajoute du liquide si c'est trop épais.",
            '**Pour un petit-déjeuner complet**, ajoute une dose de whey une fois le mélange tiédi, et un fruit.',
          ],
        },
      ],
    },
    {
      h2: 'Quand la prendre',
      blocks: [
        {
          type: 'list',
          items: [
            '**Au petit-déjeuner**, avec ta whey.',
            '**1 à 2 heures avant la séance** : un bol de crème de riz, léger et rapide.',
            '**Après la séance**, avec ta whey, si tu as faim et que ton prochain repas est loin.',
          ],
        },
      ],
    },
    {
      h2: "Crème de riz, flocons d'avoine ou gainer ?",
      blocks: [
        {
          type: 'list',
          items: [
            "**Flocons d'avoine** : plus riches en fibres, donc plus rassasiants, mais plus lourds juste avant une séance.",
            '**Crème de riz** : plus rapide et plus légère, et tu peux en régler la quantité.',
            "[Gainer](/blog/gainer-prise-de-masse-comment-choisir) : protéines et glucides déjà mélangés dans un seul shaker. C'est plus simple, mais tu ne règles pas la proportion entre les deux.",
          ],
        },
      ],
    },
  ],
  faq: [
    {
      q: 'La crème de riz contient-elle du gluten ?',
      a: "Le riz ne contient pas de gluten, et nos trois crèmes de riz n'ont pas de gluten dans leur recette. En revanche, les trois sont fabriquées dans des ateliers qui manipulent du gluten ou des céréales (étiquettes des fabricants). Si tu es cœliaque, vérifie l'étiquette avec nous avant d'acheter.",
    },
    {
      q: 'Combien de crème de riz par jour ?',
      a: 'Ça dépend de tes besoins en glucides et de ton objectif. Les portions des étiquettes vont de 25 à 40 g, soit 19 à 29 g de glucides. Commence par une portion, et ajuste selon ta faim et ta séance.',
    },
    {
      q: 'La crème de riz fait-elle grossir ?',
      a: "Non, pas plus qu'un autre féculent : c'est ton total de calories sur la journée qui compte. Une portion de 40 g de Nutrimuscle neutre apporte 146 kcal.",
    },
    {
      q: 'Crème de riz neutre ou aromatisée ?',
      a: 'Neutre si tu veux la sucrer toi-même ou cuisiner salé. Aromatisée si tu veux un bol prêt à manger : nos crèmes de riz aromatisées (Nutrimuscle vanille et chocolat, Trained by JP, PER4M) ne contiennent pas de sucre ajouté : elles sont édulcorées au sucralose (compositions des fabricants).',
    },
    {
      q: 'Où acheter de la crème de riz près de Coignières ?',
      a: 'Dans notre boutique, au 8 rue du Pont des Landes à Coignières, du lundi au samedi de 11 h à 19 h. Tu peux aussi commander sur le site et retirer tout de suite en boutique.',
    },
  ],
  products: [
    { handle: 'creme-de-riz-bio', label: 'Crème de Riz (Nutrimuscle)' },
    { handle: 'cream-of-rice-creme-de-riz-2-kg', label: 'Cream of Rice (Trained by JP)' },
    { handle: 'cream-of-rice-per4m-creme-de-riz-2-kg', label: 'Cream of Rice (PER4M)' },
  ],
  categories: [{ slug: 'glucides', label: 'Glucides' }],
  related: ['gainer-prise-de-masse-comment-choisir', 'prise-de-masse-complements-et-organisation'],
}
