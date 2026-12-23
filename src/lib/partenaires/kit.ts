// Kit d'un partenaire : images de l'Agent Instagram et textes de Digital
// (22/12/2026, cadres refaits le 23/12). [CODE] devient son code. Chaque image a
// un cadre « CODE : » vide : le site y écrit le code, rien à préparer par partenaire.
export interface Visuel {
  image: string
  /** Fichier donné au téléchargement, sans le code. */
  nom: string
  titre: string
  alt: string
  texte: string
  hauteur: number
  /** Où écrire le code, à droite de « CODE : » : bas des lettres, bord gauche et taille, en pixels de l'image. */
  cadre: { base: number; gauche: number; taille: number }
}

export const MENTION = 'Collaboration commerciale avec BodyStart Nutrition'

const STORY = { hauteur: 1920, cadre: { base: 1461, gauche: 304, taille: 64 } }
const POST = { hauteur: 1350, cadre: { base: 1139, gauche: 293, taille: 60 } }

export const STORIES: Visuel[] = [
  {
    image: '/partenaires/story-1-v3.jpg',
    nom: 'bodystart-story-1',
    titre: 'Mon code −5 %',
    alt: 'Story « −5 % avec mon code chez BodyStart », pot de whey',
    texte: `${MENTION}. −5 % chez BodyStart avec mon code [CODE], en boutique et en ligne.`,
    ...STORY,
  },
  {
    image: '/partenaires/story-2-v3.jpg',
    nom: 'bodystart-story-2',
    titre: 'Un conseil au comptoir',
    alt: 'Story « Ta whey sans créatine ? », pot de créatine sur fond noir',
    texte: `${MENTION}. Tu hésites sur ta whey ou ta créatine ? Passe à Coignières, et −5 % avec [CODE].`,
    ...STORY,
  },
  {
    image: '/partenaires/story-3-v2.jpg',
    nom: 'bodystart-story-3',
    titre: "Commande, passe, c'est prêt",
    alt: "Story « Commande. Passe. C'est prêt. », rayon de la boutique",
    texte: `${MENTION}. Tu commandes en ligne et tu retires tout de suite en boutique, −5 % avec [CODE].`,
    ...STORY,
  },
  {
    image: '/partenaires/story-4-v2.jpg',
    nom: 'bodystart-story-4',
    titre: 'Ta whey à Coignières',
    alt: 'Story avec le rayon de la boutique de Coignières en plein écran',
    texte: `${MENTION}. Ta whey t'attend à la boutique de Coignières, avec conseil au comptoir et −5 % avec [CODE].`,
    ...STORY,
    cadre: { ...STORY.cadre, base: 1449 },
  },
  {
    image: '/partenaires/story-5-v3.jpg',
    nom: 'bodystart-story-5',
    titre: 'Prise de masse',
    alt: 'Story « Prise de masse : on en parle ? », sac de gainer',
    texte: `${MENTION}. Tu galères à manger assez ? Demande-leur conseil à Coignières, −5 % avec [CODE].`,
    ...STORY,
  },
  {
    image: '/partenaires/story-6.jpg',
    nom: 'bodystart-story-6',
    titre: 'Code + cagnotte',
    alt: 'Story « −5 % avec mon code, +3 % en cagnotte », pot de whey',
    texte: `${MENTION}. −5 % avec mon code [CODE]. 3 % de ton achat vont dans ta cagnotte BodyStart, et 3 € de plus dans ta cagnotte au premier achat. Donne ton numéro en caisse ou connecte-toi sur le site.`,
    ...STORY,
  },
]

export const POSTS: Visuel[] = [
  {
    image: '/partenaires/post-1-v3.jpg',
    nom: 'bodystart-post-1',
    titre: "Ta whey t'attend",
    alt: "Post « Ta whey t'attend chez BodyStart », pot de whey",
    ...POST,
    texte: `${MENTION}.

Protéines, créatine, gainers : tout est en rayon chez BodyStart, à Coignières. Conseil au comptoir, retrait immédiat en boutique, ou livraison chez toi.

Les protéines contribuent à augmenter et à maintenir la masse musculaire. Ça complète tes repas, ça ne les remplace pas.

−5 % sur ta commande avec mon code [CODE], en boutique et sur bodystart-nutrition.fr.`,
  },
  {
    image: '/partenaires/post-2-v3.jpg',
    nom: 'bodystart-post-2',
    titre: 'Whey et créatine',
    alt: 'Post « Whey + créatine : la base », pot de créatine',
    ...POST,
    texte: `${MENTION}.

Whey + créatine : la base. La créatine augmente la performance physique lors d'exercices brefs et intenses, à partir de 3 g par jour.

−5 % avec mon code [CODE] chez BodyStart Nutrition, en boutique à Coignières ou sur bodystart-nutrition.fr.`,
  },
  {
    image: '/partenaires/post-3-v2.jpg',
    nom: 'bodystart-post-3',
    titre: 'En ligne, retiré en boutique',
    alt: 'Post « Commande en ligne, retire à Coignières », rayon de la boutique',
    ...POST,
    texte: `${MENTION}.

Commande sur bodystart-nutrition.fr, passe à Coignières, c'est prêt : retrait gratuit et immédiat aux heures d'ouverture. Ou livraison en point relais ou à domicile partout en France.

Boutique : 8 rue du Pont des Landes, du lundi au samedi, 11 h à 19 h. −5 % avec mon code [CODE].`,
  },
]

export const A_DIRE: { phrase: string; note?: string }[] = [
  { phrase: '−5 % chez BodyStart Nutrition avec mon code [CODE], en boutique à Coignières et sur bodystart-nutrition.fr.' },
  { phrase: "C'est là que j'achète ma whey.", note: "Seulement si c'est vrai." },
  { phrase: "Tu commandes en ligne et tu retires en boutique tout de suite, aux heures d'ouverture." },
  { phrase: 'Ils te conseillent au comptoir selon ton objectif.' },
  { phrase: 'Les protéines contribuent à augmenter et à maintenir la masse musculaire.' },
  { phrase: "La créatine augmente la performance physique lors d'exercices brefs et intenses, à partir de 3 g par jour." },
  { phrase: 'Boutique à Coignières, 8 rue du Pont des Landes, du lundi au samedi, 11 h à 19 h.' },
  { phrase: 'Livraison en point relais ou à domicile partout en France.' },
  { phrase: 'Nutrimuscle, DY Nutrition, PER4M, Eric Favre : il y a le choix en rayon.' },
  { phrase: 'Ça complète mon alimentation, ça ne la remplace pas.' },
  { phrase: 'Demande-leur conseil sur la dose qui te va.' },
  {
    phrase: 'Tu as −5 % avec mon code. En plus, 3 % de ton achat vont dans ta cagnotte BodyStart, et tu as 3 € de plus dans ta cagnotte au premier achat.',
    note: "Ton client doit donner son numéro en caisse ou être connecté sur le site, sinon sa cagnotte n'est pas créditée.",
  },
]

export const A_EVITER: [string, string][] = [
  [`Un contenu sans « ${MENTION} »`, 'Mention obligatoire (loi du 9 juin 2023), dès le début et visible tout du long. Taguer @bodystart_nutrition ne suffit pas.'],
  ["« Ça m'a fait prendre 5 kg de muscle en un mois »", 'Aucun résultat chiffré promis : c’est dans ton accord.'],
  ["« Ça soigne les douleurs, ça booste l'immunité »", 'Un complément ne prévient et ne soigne aucune maladie.'],
  ['« Le meilleur magasin de France », « les moins chers »', 'Impossible à prouver : publicité trompeuse.'],
  ['« Le pot est à 29,90 € »', 'Les prix changent : un prix écrit dans un post devient faux. Ton code suffit.'],
  [
    '« Mon code se cumule avec tes bons de cagnotte »',
    'Faux : le code ne se cumule ni avec un autre code ni avec un bon de cagnotte. Ton client gagne sa cagnotte sur l’achat, mais il ne peut pas utiliser un bon en même temps que ton code.',
  ],
  ['Montrer ou citer un booster ou un brûleur de graisse', 'Interdit par ton accord.'],
  ["« Prends-en 3 doses par jour, plus c'est mieux »", 'On ne dépasse pas la dose indiquée sur le pot.'],
  ["« Pour les ados, c'est parfait »", 'Offre réservée aux adultes.'],
  ["« Je l'utilise depuis des années », si ce n'est pas vrai", 'Un faux témoignage est une pratique trompeuse.'],
  ["Le visage d'un client sans son accord écrit", "Droit à l'image."],
]

export const avecCode = (texte: string, code: string) => texte.replaceAll('[CODE]', code)

export const LARGEUR = 1080
/** Bord droit de la zone libre du cadre. */
export const DROITE = 960
export const VERT = '#1F4D14'
