import { RELAIS_OFFERT } from './shipping'
/**
 * Registre des pages catégories SEO (/categories/[slug]).
 *
 * Les slugs sont VOLONTAIREMENT identiques aux filtres `?cat=` de /products
 * (cf. lib/liste-produits) : une seule taxonomie.
 * Chaque intro est UNIQUE, answer-first (c'est quoi / pour qui / comment
 * choisir), voix de marque, allégations UE 1924/2006 propres.
 *
 * Consommé par : /categories/[slug], le sitemap, le footer (maillage entrant),
 * et /llms.txt (src/lib/llms.ts).
 */

export interface CategoryPage {
  slug: string
  /** productType Shopify exact (filtre Storefront `product_type:'…'`). */
  productType: string
  /**
   * Autres types Shopify affichés sur la même page, après le premier (menu du
   * 22/12/2026) : Snacks et Boissons avec les barres, Boosters dans Santé.
   */
  autresTypes?: string[]
  label: string
  /** Title SEO sans le suffixe global (≤ 60 car.). */
  metaTitle: string
  /** ≤ 155 car. */
  metaDescription: string
  h1: string
  /** Titre du texte de conseil, sous la grille. */
  titreConseil: string
  /** 100-200 mots, answer-first. Inline autorisé : aucun (texte brut). */
  intro: string[]
  /** Produits phares liés dans le bloc « Nos choix » (handles RÉELS). */
  featured: { handle: string; label: string }[]
  /** Article(s) de blog liés (slugs du registre blog). */
  guides: { slug: string; label: string }[]
  /** FAQ affichée sous la grille + JSON-LD FAQPage, mot pour mot. Liens `[texte](/chemin)` permis dans les réponses. */
  faq?: { q: string; a: string }[]
  /**
   * Bloc « en rayon à Coignières, retrait immédiat » sous l'intro, avec les
   * temps de trajet depuis Saint-Quentin-en-Yvelines (lib/zone-locale) :
   * rayons les plus cherchés en local (31/10/2026).
   */
  blocLocal?: boolean
  /**
   * Rayon vendu au comptoir (décision de Gestion du 18/11/2026 pour les
   * pré-workouts) : encadré « en boutique » sous l'intro, toujours affiché,
   * avec l'adresse, les horaires et le téléphone de BODY_START_STORES. Quand
   * aucun produit n'est en ligne, la grille vide et « Le rayon se remplit »
   * disparaissent : l'encadré suffit, la page reste au menu et au sitemap.
   */
  enBoutique?: { titre: string; texte: string }
  /**
   * Bloc « Pour composer le tien, en ligne » calculé sur le stock
   * (lib/composer-pre-workout) à la place de `featured` : une ligne par
   * ingrédient en stock, rien si tout est épuisé.
   */
  composer?: { titre: string; texte: string }
}

export const CATEGORY_PAGES: CategoryPage[] = [
  {
    slug: 'proteines',
    productType: 'Protéines',
    blocLocal: true,
    label: 'Protéines',
    metaTitle: 'Protéines : whey, isolate, mix et gainers',
    metaDescription:
      "Whey, isolate, mix, clear whey, gainer, protéines végétales et d'œuf : en rayon à Coignières (78), livrées partout en France. Conseil gratuit en boutique.",
    h1: 'Protéines en poudre : whey, isolate, mix et gainers',
    titreConseil: 'Bien choisir ta protéine',
    intro: [
      "Une protéine en poudre sert à une chose simple : atteindre ton quota de protéines du jour quand l'assiette ne suffit pas. Les protéines contribuent au maintien et au développement de la masse musculaire. C'est le complément le plus utile en musculation, et le premier qu'on conseille au comptoir.",
      "Comment choisir ? Si tu débutes ou que tu cherches le meilleur rapport qualité-prix, une whey concentrée (~70-80 % de protéines) fait parfaitement le travail. Si tu digères mal le lactose ou que tu veux le produit le plus pur en sèche, passe sur une isolate (environ 80 à 90 % de protéines, très peu de lactose). Et si ton problème est de manger assez en prise de masse, un gainer ajoute des calories pratiques à ta journée.",
    ],
    featured: [
      { handle: 'whey-native-protimuscle', label: 'Whey Native Protimuscle, la valeur sûre' },
      { handle: 'iso-fusion-protein', label: 'Iso Fusion Protein, pois, œuf et lait' },
      { handle: 'mutant-mass', label: 'Mutant Mass, le gainer prise de masse' },
    ],
    guides: [
      { slug: 'whey-ou-isolate-quelle-difference', label: 'Whey ou isolate : quelle différence ?' },
      { slug: 'quand-prendre-sa-whey', label: 'Quand prendre sa whey ?' },
      { slug: 'proteines-vegetales-musculation', label: 'Protéines végétales : bien les choisir' },
      { slug: 'gainer-prise-de-masse-comment-choisir', label: 'Gainer : pour qui et comment le choisir ?' },
      { slug: 'combien-de-proteines-par-jour', label: 'Combien de protéines par jour pour prendre du muscle ?' },
      { slug: 'quelle-whey-choisir-debutant', label: 'Quelle whey choisir quand on débute ?' },
      { slug: 'whey-francaise-laquelle-choisir', label: 'Whey française : laquelle choisir ?' },
      { slug: 'whey-native-c-est-quoi', label: 'Whey native : ce que ça veut dire' },
      { slug: 'clear-whey-c-est-quoi', label: "Clear whey : c'est quoi, pour qui ?" },
    ],
    faq: [
      {
        q: "Whey, isolate, clear ou gainer : comment choisir ?",
        a:
          "Commence par ton besoin. Une whey pour compléter tes apports au quotidien ; une isolate si tu veux plus de protéines par dose et très peu de lactose ; une clear si tu préfères une boisson légère, façon jus ; un gainer si ton problème est de manger assez en prise de masse. Le détail est dans [Whey ou isolate : quelle différence](/blog/whey-ou-isolate-quelle-difference), [Clear whey : c'est quoi](/blog/clear-whey-c-est-quoi) et [Gainer : comment le choisir](/blog/gainer-prise-de-masse-comment-choisir). Et si tu vois « native » sur un pot : [ce que ça veut dire](/blog/whey-native-c-est-quoi).",
      },
      {
        q: "Quelle dose par jour ?",
        a:
          "La dose est celle du fabricant : elle est indiquée sur chaque fiche, reprise de l'étiquette. Combien de protéines te faut-il au total dans la journée ? On fait le calcul dans [Combien de protéines par jour](/blog/combien-de-proteines-par-jour). La poudre complète ton alimentation, elle ne la remplace pas.",
      },
      {
        q: "Quand la prendre ?",
        a:
          "Les fabricants indiquent en général après l'entraînement, au petit-déjeuner ou en collation : le mode d'emploi est repris sur chaque fiche. On détaille les moments dans [Quand prendre sa whey](/blog/quand-prendre-sa-whey) et, pour le gainer, dans [Gainer : comment le choisir](/blog/gainer-prise-de-masse-comment-choisir).",
      },
      {
        q: "Je peux la retirer en boutique ?",
        a:
          "Oui. Retrait gratuit et immédiat pour les produits en stock, aux heures d'ouverture, à [notre boutique de Coignières](/stores). Tu peux aussi venir sans commander : on te montre les étiquettes et on t'aide à choisir.",
      },
    ],
  },
  {
    slug: 'creatine',
    productType: 'Créatine',
    blocLocal: true,
    label: 'Créatine',
    // Réécrits le 25/09/2026 pour le taux de clic (position 7, 0 clic dans Search Console).
    metaTitle: 'Créatine monohydrate : pure ou aromatisée, bien la choisir',
    metaDescription:
      `Créatine monohydrate pure ou aromatisée, des marques qu'on utilise nous-mêmes. 3 g par jour. Conseil gratuit à Coignières, point relais offert ${RELAIS_OFFERT}.`,
    h1: 'Créatine monohydrate : pure ou aromatisée',
    titreConseil: 'Bien choisir ta créatine',
    intro: [
      "La créatine est l'un des compléments les plus étudiés de la nutrition sportive. Prise à raison de 3 g par jour, elle améliore les capacités physiques en cas de séries successives d'exercices très intenses de courte durée, comme les séries lourdes en musculation. La forme de référence est la créatine monohydrate, à prendre tous les jours, à l'heure qui t'arrange.",
      "Comment choisir ? Toutes nos créatines sont de la créatine monohydrate en poudre : la différence se joue sur le goût (neutre, à mélanger à ta boisson, ou aromatisée) et la finesse de mouture (micronisée, elle se dissout mieux). L'une des versions aromatisées ajoute aussi bêta-alanine, taurine et vitamines B. Pas besoin de phase de charge : la régularité fait tout. Comme tout complément, elle s'utilise dans le cadre d'une alimentation variée et équilibrée et d'un mode de vie sain. Elle s'adresse aux adultes qui s'entraînent de façon intense.",
    ],
    featured: [
      { handle: 'dedicated-nutrition-micronized-creatine-monohydrate', label: 'Micronized Creatine Monohydrate Dedicated, sans arôme' },
      { handle: 'clear-pro-creatine', label: 'Clear Pro Creatine Eric Favre, version aromatisée' },
    ],
    guides: [
      { slug: 'creatine-avant-ou-apres-seance', label: 'Créatine : avant ou après la séance ?' },
      { slug: 'creatine-pour-les-femmes', label: 'La créatine pour les femmes' },
      { slug: 'complements-debutant-musculation', label: 'Par quoi commencer en musculation ?' },
      { slug: 'creatine-monohydrate-laquelle-choisir', label: 'Bien choisir sa créatine monohydrate' },
    ],
    faq: [
      {
        q: "Combien de créatine prendre par jour ?",
        a:
          "3 g par jour, tous les jours : c'est la dose à laquelle la réglementation européenne reconnaît l'effet de la créatine sur les séries d'exercices très intenses de courte durée. La dose par mesure varie selon les marques : ne dépasse jamais la dose journalière indiquée sur l'étiquette.",
      },
      {
        q: "À quel moment prendre sa créatine ?",
        a:
          "Quand tu veux : ce qui compte, c'est la prise quotidienne, pas l'heure. Le plus simple est de l'associer à un geste que tu fais tous les jours, dans ton shaker de whey ou au petit-déjeuner, y compris les jours de repos.",
      },
      {
        q: "Faut-il faire une phase de charge ?",
        a:
          "Non, ce n'est pas nécessaire : l'effet bénéfique de la créatine est obtenu avec 3 g par jour, tous les jours. La phase de charge (plusieurs prises par jour pendant quelques jours) fait dépasser la dose journalière indiquée sur l'étiquette.",
      },
      {
        q: "Micronisée, neutre ou aromatisée : quelle différence ?",
        a:
          "C'est toujours de la créatine monohydrate. Micronisée veut dire moulue plus finement : elle se dissout mieux et laisse moins de dépôt au fond du shaker. Neutre, elle se mélange à n'importe quelle boisson ; aromatisée, elle se boit simplement dans de l'eau. Regarde aussi la composition : une version aromatisée ajoute bêta-alanine, taurine et vitamines B.",
      },
    ],
  },
  {
    slug: 'barres-proteinees',
    productType: 'Barres protéinées',
    autresTypes: ['Snacks', 'Boissons'],
    label: 'Barres et boissons',
    // Créé le 25/09/2026 : Search Console montrait l’accueil sur « barre protéinée » (35 affichages, position 7).
    metaTitle: 'Barres protéinées : environ 20 g de protéines par barre',
    metaDescription:
      `Crunch Bar, Barre Délice, Flapjack : environ 20 g de protéines par barre, dès 2,90 €. Retrait gratuit à Coignières, point relais offert ${RELAIS_OFFERT}.`,
    h1: 'Barres protéinées : environ 20 g de protéines par barre',
    titreConseil: 'Bien choisir ta barre',
    intro: [
      "Une barre protéinée, c'est l'en-cas pratique quand tu n'as pas de shaker sous la main : autour de 20 g de protéines dans une barre qui se glisse dans un sac de sport ou un tiroir de bureau. On en a trois styles en rayon : la Crunch Bar de Warrior qui croustille, la Barre Délice d'Eric Favre enrobée de chocolat, et le Flapjack de Warrior, moelleux, aux flocons d'avoine.",
      "Comment choisir ? Regarde d'abord la texture et le goût : c'est ce qui fait qu'on la finit. Puis la source de protéines (lait, collagène, soja, féverole ou gélatine selon la barre) et les édulcorants : les barres au maltitol peuvent avoir des effets laxatifs en cas de consommation excessive. Compte une à deux barres par jour, pas plus. Une barre reste un en-cas : elle ne remplace pas un repas.",
    ],
    featured: [
      { handle: 'crunch-bar-barre-proteinee', label: 'Crunch Bar Warrior, la croustillante' },
      { handle: 'barre-delice-needs-barre-proteinee', label: 'Barre Délice Eric Favre, 3 goûts' },
      { handle: 'warrior-raw-protein-flapjack-75-g', label: 'Flapjack Warrior, aux flocons d’avoine' },
    ],
    guides: [
      { slug: 'combien-de-proteines-par-jour', label: 'Combien de protéines par jour ?' },
      { slug: 'complements-debutant-musculation', label: 'Par quoi commencer en musculation ?' },
    ],
    faq: [
      {
        q: 'Combien de protéines dans une barre protéinée ?',
        a:
          "Autour de 20 g : 20 g pour la Crunch Bar (64 g, goût Salted Caramel), 20 à 21 g pour la Barre Délice (58 g) selon le goût et 20,1 g pour le Flapjack (75 g, goût Double Chocolate). Les valeurs exactes de chaque goût sont sur l'emballage.",
      },
      {
        q: 'Combien de barres protéinées par jour ?',
        a:
          'Une à deux, en collation ou après la séance. Les barres au maltitol, comme la Crunch Bar et la Barre Délice, peuvent avoir des effets laxatifs en cas de consommation excessive. Une barre ne remplace pas un repas.',
      },
      {
        q: 'Barre protéinée ou shaker de whey ?',
        a:
          'Les deux apportent autour de 20 g de protéines. Le shaker revient moins cher par dose et se boit juste après la séance ; la barre se mange sans rien préparer, pratique en déplacement ou au bureau. Beaucoup gardent la whey à la maison et une barre dans le sac.',
      },
      {
        q: 'Crunch Bar, Barre Délice ou Flapjack : laquelle choisir ?',
        a:
          "La Crunch Bar pour le croustillant façon barre chocolatée (2,4 g de sucres pour le goût Salted Caramel). La Barre Délice pour un enrobage chocolat plus fondant, en trois goûts. Le Flapjack pour une barre moelleuse aux flocons d'avoine (7,6 g de fibres pour le goût Double Chocolate). Toutes sont aussi en boutique à Coignières.",
      },
    ],
  },
  {
    slug: 'pre-workout',
    productType: 'Pré-workout',
    label: 'Pré-workout',
    metaTitle: 'Pré-workout avec ou sans caféine : comment choisir',
    metaDescription:
      'Pré-workout avec ou sans caféine : on le choisit avec toi au comptoir de notre boutique de Coignières (78). Conseil gratuit, sans rendez-vous.',
    h1: 'Pré-workout : avec ou sans caféine ?',
    titreConseil: 'Bien choisir ton pré-workout',
    // Version « en boutique, conseil au comptoir » (décision de Gestion du
    // 18/11/2026) : les pré-workouts se choisissent en boutique, la page
    // reste au menu et au sitemap même sans produit en ligne.
    intro: [
      "Un pré-workout se prend 20 à 30 minutes avant la séance. Deux familles : les formules avec caféine, dont la teneur par dose est indiquée sur l'étiquette, et les formules dites « pump », sans stimulant, construites autour de la citrulline et de la bêta-alanine.",
      "Les pré-workouts se choisissent au comptoir de notre boutique de Coignières. On regarde avec toi l'heure de ta séance, ta tolérance à la caféine et ce que tu en prends déjà dans la journée (café, boissons énergisantes), puis on compare les étiquettes ensemble.",
    ],
    enBoutique: {
      // L'adresse, les horaires et le téléphone sont dans la carte à côté.
      // « en poudre » : le Rage Energy Shot, avec caféine, est vendu en ligne et
      // proposé plus bas. À revoir si une poudre avec caféine passe en ligne.
      titre: "D'autres pré-workouts en boutique",
      texte:
        'En ligne, nos pré-workouts en poudre sont sans stimulant. Les autres se choisissent au comptoir, avec nos conseils.',
    },
    // Liens calculés sur le stock (demande de l'Agent Digital du 21/11/2026) :
    // L-citrulline pure, bêta-alanine, shot avec caféine (lib/composer-pre-workout).
    featured: [],
    composer: {
      titre: 'Pour composer le tien, en ligne',
      texte: "Les ingrédients qu'on retrouve dans la plupart des formules, à l'unité :",
    },
    guides: [{ slug: 'pre-workout-avec-ou-sans-cafeine', label: 'Pré-workout : avec ou sans caféine ?' }],
    faq: [
      {
        q: 'Pré-workout avec ou sans caféine : lequel choisir ?',
        a:
          "Avec caféine si tu t'entraînes le matin ou en début d'après-midi et que tu la tolères bien. Sans caféine pour les séances du soir ou si la caféine te gêne : elle met plusieurs heures à s'éliminer et peut retarder l'endormissement. Si tu es hypertendu ou sous traitement, demande d'abord l'avis de ton médecin.",
      },
      {
        q: 'Combien de caféine par jour ?',
        a:
          "Additionne la caféine de ton pré-workout, de tes cafés et de tes boissons énergisantes. Pour un adulte en bonne santé, l'Autorité européenne de sécurité des aliments (EFSA) considère que jusqu'à 200 mg en une prise et 400 mg sur la journée, toutes sources confondues, ne posent pas de problème de sécurité. Les produits riches en caféine sont déconseillés aux enfants et aux femmes enceintes ou allaitantes. Ne dépasse jamais la dose indiquée sur l'étiquette.",
      },
      {
        q: 'Peut-on composer son propre pré-workout ?',
        a:
          "Oui. Les formules sans caféine reposent surtout sur la citrulline (souvent en malate de citrulline) et la bêta-alanine, qu'on vend aussi à l'unité. Suis la dose journalière de chaque étiquette et fais le total si tu prends aussi un pré-workout qui en contient déjà. La bêta-alanine peut donner des picotements passagers sur la peau, un effet connu de cet acide aminé.",
      },
      {
        q: 'Où acheter un pré-workout près de Saint-Quentin-en-Yvelines ?',
        a:
          "Dans notre boutique, 8 Rue du Pont des Landes, 78310 Coignières (07 61 84 75 80), du lundi au samedi de 11 h à 19 h. On te montre les formules avec et sans caféine et on compare les étiquettes avec toi. Conseil gratuit, sans rendez-vous.",
      },
    ],
  },
  {
    slug: 'acides-amines',
    productType: 'Acides aminés',
    label: 'Acides aminés',
    metaTitle: 'Acides aminés : EAA, BCAA, glutamine, citrulline',
    metaDescription:
      'EAA complets, BCAA, glutamine, citrulline et bêta-alanine. Le rayon acides aminés au complet, à Coignières et en livraison partout en France.',
    h1: 'Acides aminés : EAA, BCAA, glutamine et citrulline',
    titreConseil: 'Bien choisir tes acides aminés',
    intro: [
      "Les acides aminés sont les briques des protéines. En complément, on les utilise de façon ciblée : les EAA (9 acides aminés essentiels) comme boisson d'entraînement complète, les BCAA en boisson pendant la séance, la citrulline et la bêta-alanine autour de l'entraînement, la glutamine après.",
      "Comment choisir ? Si ton apport en protéines est déjà solide, les acides aminés sont un confort, pas une priorité. Si tu dois choisir un seul produit, les EAA contiennent les BCAA plus les six autres essentiels. Entraînement à jeun ou alimentation végétarienne : c'est là qu'ils prennent le plus de sens.",
    ],
    featured: [
      { handle: 'hit-eaa', label: 'HIT EAA DY Nutrition, les essentiels à 26,90 €' },
      { handle: 'yeaah-eaa', label: 'YEAAH EAA Dedicated' },
    ],
    guides: [
      { slug: 'eaa-ou-bcaa-lequel-prendre', label: 'EAA ou BCAA : lequel prendre ?' },
      { slug: 'citrulline-malate-ou-l-citrulline', label: 'Citrulline malate ou L-citrulline : quelle différence ?' },
    ],
    faq: [
      {
        q: "EAA ou BCAA : lequel choisir ?",
        a:
          "Si tu dois choisir un seul produit, les EAA contiennent les BCAA plus les six autres essentiels. Si ton apport en protéines est déjà solide, les acides aminés sont un confort, pas une priorité. On compare les deux dans [EAA ou BCAA : lequel prendre](/blog/eaa-ou-bcaa-lequel-prendre).",
      },
      {
        q: "Poudre ou comprimés ?",
        a:
          "La poudre se boit pendant la séance, avec l'eau de ta gourde ; les comprimés se prennent avec un verre d'eau, sans rien préparer. Le contenu par dose n'est pas le même d'un produit à l'autre : compare sur les fiches, et prends ce que tu utiliseras vraiment.",
      },
      {
        q: "Quand les prendre, et à quelle dose ?",
        a:
          "Les EAA et les BCAA en boisson pendant la séance, la citrulline et la bêta-alanine autour de l'entraînement, la glutamine après. La dose est celle du fabricant, indiquée sur chaque fiche.",
      },
      {
        q: "Je peux les retirer en boutique ?",
        a:
          "Oui, gratuitement et tout de suite pour les produits en stock, aux heures d'ouverture, à [notre boutique de Coignières](/stores). Tu hésites sur un parfum ? Demande-nous conseil.",
      },
    ],
  },
  {
    slug: 'bruleurs',
    productType: 'Brûleur',
    label: 'Brûleurs',
    metaTitle: 'Brûleurs : L-carnitine et CLA',
    metaDescription:
      'L-carnitine, CLA et formules avec caféine pour accompagner une sèche. À utiliser avec un déficit calorique. Conseil en boutique à Coignières.',
    h1: 'Brûleurs : L-carnitine et CLA',
    titreConseil: 'Bien choisir ton brûleur',
    intro: [
      "Soyons clairs : aucun complément ne fait perdre de gras sans déficit calorique. Les produits de ce rayon (L-carnitine, CLA, formules avec caféine) s'utilisent en accompagnement d'une sèche déjà structurée : alimentation contrôlée, entraînement régulier, sommeil correct.",
      "Comment choisir ? La L-carnitine est le grand classique autour de l'entraînement, le CLA un acide gras en softgel, à prendre une fois par jour, et les formules complètes combinent plusieurs ingrédients (caféine, plantes, vitamines) pour les pratiquants avancés. Si tu démarres ta sèche, viens en boutique avec tes objectifs : on te dira honnêtement si un brûleur a sa place dans ton plan. Et parfois, la réponse est non.",
    ],
    featured: [
      { handle: 'l-carnitine-1500-120-gelules', label: 'L-Carnitine 1500, la carnitine en gélules' },
      { handle: 'cla-dy-90-softgels', label: 'CLA DY Nutrition, 1 softgel par jour' },
    ],
    guides: [
      { slug: 'comment-faire-une-seche', label: 'Comment faire une sèche : le guide complet' },
      { slug: 'bruleurs-de-graisse-ca-marche', label: 'Brûleurs de graisse : est-ce que ça marche ?' },
      { slug: 'l-carnitine-liquide-ou-gelules', label: 'L-carnitine : liquide ou gélules ?' },
      { slug: 'combien-de-proteines-par-jour', label: 'Combien de protéines par jour ?' },
    ],
    faq: [
      {
        q: "Un brûleur fait-il maigrir ?",
        a:
          "Soyons clairs : aucun complément ne fait perdre de gras sans déficit calorique. Ces produits s'utilisent en accompagnement d'une sèche déjà structurée : alimentation contrôlée, entraînement régulier, sommeil correct. Commence par [Brûleurs de graisse : est-ce que ça marche ?](/blog/bruleurs-de-graisse-ca-marche) et [Comment faire une sèche](/blog/comment-faire-une-seche).",
      },
      {
        q: "L-carnitine liquide ou en gélules ?",
        a:
          "C'est surtout une question de pratique : le liquide se dose au bouchon, les gélules s'emportent partout. On compare les deux dans [L-carnitine : liquide ou gélules](/blog/l-carnitine-liquide-ou-gelules).",
      },
      {
        q: "Quelle dose, et quand ?",
        a:
          "La dose et le moment sont indiqués sur chaque fiche : le mode d'emploi du fabricant, ou notre conseil quand on le donne plus prudent (c'est le cas de la L-carnitine liquide). Ne dépasse jamais la dose de l'étiquette, et ne cumule pas plusieurs produits qui contiennent de la caféine (café, pré-workout, brûleur).",
      },
      {
        q: "Où sont les autres brûleurs ?",
        a:
          "On garde une partie de la gamme au comptoir, pour te conseiller en direct. Passe nous voir [à la boutique de Coignières](/stores) avec tes objectifs : on te dira honnêtement si un brûleur a sa place dans ton plan. Et parfois, la réponse est non.",
      },
    ],
  },
  {
    slug: 'glucides',
    productType: 'Glucides',
    label: 'Glucides',
    metaTitle: "Glucides : crème de riz, dextrine, boissons d'effort",
    metaDescription:
      "Crème de riz, Cluster Dextrin et boissons d'effort : des glucides pratiques pour la prise de masse et l'entraînement. Conseil gratuit à Coignières.",
    h1: "Glucides : crème de riz, Cluster Dextrin et boissons d'effort",
    titreConseil: 'Bien choisir tes glucides',
    intro: [
      "Les glucides en poudre servent deux objectifs : ajouter des calories en prise de masse sans manger plus de volume (crème de riz), et apporter des glucides pendant ou autour des séances longues (Cluster Dextrin, boissons d'effort glucidiques).",
      "Comment choisir ? Pour augmenter tes apports quotidiens, la crème de riz se mélange à la whey ou au lait en collation. Pour les séances longues, une dextrine cyclique comme le Cluster Dextrin se boit pendant l'effort. Le bon choix dépend surtout de ton volume d'entraînement : on en parle en boutique si besoin.",
    ],
    featured: [
      { handle: 'creme-de-riz-bio', label: 'Crème de Riz Nutrimuscle' },
      { handle: 'cluster-dextrin-dextrine-cyclique-1-2-kg', label: 'Cluster Dextrin Nutrimuscle, l’intra-training' },
      { handle: 'cream-of-rice-creme-de-riz-2-kg', label: 'Cream of Rice Trained by JP, sac de 2 kg' },
    ],
    guides: [
      { slug: 'creme-de-riz-musculation', label: 'Notre guide de la crème de riz' },
      { slug: 'prise-de-masse-complements-et-organisation', label: 'Prise de masse : comment s’organiser ?' },
    ],
    faq: [
      {
        q: "Crème de riz ou Cluster Dextrin ?",
        a:
          "La crème de riz sert à augmenter tes apports dans la journée : elle se mélange à la whey ou au lait, en collation ou au petit-déjeuner. Une dextrine cyclique comme le Cluster Dextrin se boit pendant les séances longues. Le bon choix dépend surtout de ton volume d'entraînement. Voir aussi [notre guide de la crème de riz](/blog/creme-de-riz-musculation).",
      },
      {
        q: "Quelle quantité par portion ?",
        a:
          "Celle du fabricant, indiquée sur chaque fiche : par exemple 40 g, environ 2 doseurs, pour la crème de riz Nutrimuscle. Adapte ensuite à ton objectif : en prise de masse, voir [Prise de masse : compléments et organisation](/blog/prise-de-masse-complements-et-organisation).",
      },
      {
        q: "Comment la préparer ?",
        a:
          "La crème de riz en poudre est précuite : elle se mélange en quelques secondes au shaker, avec de l'eau, du lait ou ta whey. Elle sert aussi de base de porridge express.",
      },
      {
        q: "Je peux la retirer en boutique ?",
        a:
          "Oui, retrait gratuit et immédiat pour les produits en stock, aux heures d'ouverture, à [notre boutique de Coignières](/stores).",
      },
    ],
  },
  {
    slug: 'sante',
    productType: 'Santé',
    // Le rayon Boosters a rejoint Santé le 22/12/2026 (301 dans next.config).
    autresTypes: ['Boosters'],
    label: 'Santé & bien-être',
    metaTitle: 'Santé : vitamines, magnésium, oméga 3, collagène',
    metaDescription:
      'Vitamine D, magnésium, ZMA, oméga 3, collagène : le rayon santé et bien-être du sportif. En stock à Coignières, livraison partout en France.',
    h1: 'Santé & bien-être : vitamines, minéraux et essentiels',
    titreConseil: 'Bien choisir tes essentiels',
    intro: [
      "Avant les compléments de performance, il y a les fondations : la vitamine D contribue au fonctionnement normal du système immunitaire, le magnésium contribue à réduire la fatigue et à une fonction musculaire normale, les oméga 3 EPA et DHA contribuent à une fonction cardiaque normale (effet obtenu avec 250 mg d'EPA et de DHA par jour). C'est le rayon qu'on recommande de regarder en premier, surtout l'hiver.",
      "Comment choisir ? Pars de ton besoin réel : coup de fatigue et entraînement intense → magnésium bisglycinate ou ZMA ; peu d'exposition au soleil d'octobre à mars → vitamine D3 ; peu de poisson gras dans l'assiette → oméga 3. Pour le collagène, choisis-le sur sa composition (dose, origine, format). Un produit à la fois, choisi pour une raison précise, en complément d'une alimentation variée et équilibrée et d'un mode de vie sain.",
      // Texte de l'ancien rayon Boosters, repris tel quel (avertissement compris).
      "Ce rayon regroupe aussi des formules à base de plantes traditionnelles (fenugrec, tribulus, maca, ashwagandha) et de zinc, en gélules ou en boisson. Ce ne sont pas des médicaments : on les choisit pour leur composition et on les utilise dans le cadre d'une hygiène de vie globale. Attention aux formules avec caféine, comme la Testorine en boisson (100 mg par bouteille). Ces formules s'adressent aux adultes et sont déconseillées aux femmes enceintes ou allaitantes.",
    ],
    featured: [
      { handle: 'vitamine-d3-k2-osavi-60-softgels', label: 'Vitamine D3 + K2 Osavi, 1 softgel par jour' },
      { handle: 'collagene-hydrolyse-osavi-type-i-iii-poudre-660-g', label: 'Collagène Hydrolysé Osavi Type I & III' },
    ],
    guides: [
      { slug: 'vitamine-d-combien-quand-pourquoi', label: 'Vitamine D : combien, quand, pourquoi ?' },
      { slug: 'magnesium-bienfaits-quelle-forme-choisir', label: 'Magnésium : quelle forme choisir ?' },
      { slug: 'multivitamines-utile-comment-choisir', label: 'Multivitamines : utiles et comment choisir ?' },
      { slug: 'complements-apres-40-ans', label: 'Quels compléments après 40 ans ?' },
      { slug: 'collagene-bienfaits-comment-choisir', label: 'Collagène : à quoi ça sert ?' },
      { slug: 'mieux-dormir-recuperation', label: 'Mieux dormir et récupérer' },
    ],
    faq: [
      {
        q: "Par quoi commencer ?",
        a:
          "Un produit à la fois, choisi pour une raison précise, en complément d'une alimentation variée et équilibrée et d'un mode de vie sain. Nos guides t'aident à faire le tri : [Vitamine D : combien, quand, pourquoi](/blog/vitamine-d-combien-quand-pourquoi), [Magnésium : quelle forme choisir](/blog/magnesium-bienfaits-quelle-forme-choisir), [Multivitamines : utiles et comment choisir](/blog/multivitamines-utile-comment-choisir), [Collagène : à quoi ça sert](/blog/collagene-bienfaits-comment-choisir).",
      },
      {
        q: "Quelle dose par jour ?",
        a:
          "Celle du fabricant, indiquée sur chaque fiche. Ne dépasse pas la dose journalière recommandée par l'étiquette, et fais attention aux cumuls : deux produits peuvent contenir la même vitamine ou le même minéral.",
      },
      {
        q: "À quel moment de la journée ?",
        a:
          "Le fabricant l'indique sur chaque fiche. Pour la vitamine D et le magnésium, nos guides détaillent les moments de prise, et [Mieux dormir et récupérer](/blog/mieux-dormir-recuperation) parle de la routine du soir.",
      },
      {
        q: "Je peux demander conseil en boutique ?",
        a:
          "Oui, c'est gratuit, et tout le rayon est aussi [en boutique à Coignières](/stores), avec retrait immédiat pour les produits en stock. Ce ne sont pas des médicaments : si tu suis un traitement, si tu es enceinte ou si tu allaites, demande d'abord l'avis de ton médecin.",
      },
    ],
  },
  {
    slug: 'accessoires',
    productType: 'Accessoires',
    label: 'Accessoires',
    metaTitle: 'Shakers et accessoires de sport',
    metaDescription:
      'Shakers de 500 et 700 ml, entonnoir à poudre, boîte à repas, sac. Livraison en France ou retrait gratuit en boutique à Coignières (78).',
    h1: 'Shakers et accessoires',
    titreConseil: 'Bien choisir ton shaker',
    intro: [
      "Un shaker se choisit d'abord à sa taille. 500 ml suffisent pour une dose de whey ou de créatine, et il se glisse facilement dans un sac. Prends plutôt 700 ml pour un gainer, ou si tu mets beaucoup d'eau : la poudre a besoin de place pour bien se mélanger.",
      "Regarde ensuite ce qui casse les grumeaux : une bille ou une grille, selon le modèle. Dans les deux cas, verse l'eau avant la poudre. Et rince ton shaker juste après, c'est le meilleur moyen d'éviter les odeurs.",
      "Le reste du rayon t'aide à t'organiser : un entonnoir pour emporter tes doses de poudre déjà prêtes, une boîte hermétique pour tes repas, un sac pour tes affaires. Les quantités sont petites. S'il te manque un modèle, dis-le-nous en boutique.",
    ],
    featured: [
      { handle: 'shaker-fit-eric-favre-500-ml-bleu', label: 'Shaker Fit Eric Favre, 500 ml avec bille' },
      { handle: 'shaker-skill-nutrition-700-ml', label: 'Shaker Skill Nutrition, 700 ml avec grille' },
      { handle: 'funnel-entonnoir-doseur', label: 'Funnel Dedicated, pour emporter tes doses' },
    ],
    guides: [],
    faq: [
      {
        q: "Quelle taille de shaker choisir ?",
        a:
          "500 ml suffisent pour une dose de whey ou de créatine, et ça se glisse facilement dans un sac. Prends plutôt 700 ml pour un gainer, ou si tu mets beaucoup d'eau : la poudre a besoin de place pour bien se mélanger.",
      },
      {
        q: "Bille ou grille ?",
        a:
          "Les deux cassent les grumeaux, selon le modèle. Dans les deux cas, verse l'eau avant la poudre.",
      },
      {
        q: "Comment éviter les odeurs ?",
        a:
          "Rince ton shaker juste après l'avoir utilisé, c'est le meilleur moyen d'éviter les odeurs.",
      },
      {
        q: "Je ne trouve pas le modèle que je cherche, je fais comment ?",
        a:
          "Les quantités sont petites : s'il te manque un modèle, dis-le-nous en boutique. Retrait gratuit et immédiat pour ce qui est en stock, à [notre boutique de Coignières](/stores).",
      },
    ],
  },
]

/** Types Shopify du rayon, dans l'ordre d'affichage. */
export function typesDuRayon(c: Pick<CategoryPage, 'productType' | 'autresTypes'>): string[] {
  return [c.productType, ...(c.autresTypes ?? [])]
}

export function getCategoryPage(slug: string): CategoryPage | undefined {
  return CATEGORY_PAGES.find((c) => c.slug === slug)
}
