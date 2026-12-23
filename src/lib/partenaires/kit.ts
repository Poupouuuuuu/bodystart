// Kit d'un partenaire : images de l'Agent Instagram et textes de Digital
// (22/12/2026). [CODE] devient son code. Les stories ont un cadre « CODE : »
// vide : le site y écrit le code, aucune image à préparer par partenaire.
export interface Visuel {
  image: string
  /** Fichier donné au téléchargement, sans le code. */
  nom: string
  titre: string
  alt: string
  texte: string
  /** Hauteur où poser le code, en pixels sur 1920. Absent : pas de cadre. */
  ligne?: number
}

export const MENTION = 'Collaboration commerciale avec BodyStart Nutrition'

export const STORIES: Visuel[] = [
  {
    image: '/partenaires/story-1.jpg',
    nom: 'bodystart-story-1',
    titre: 'Mon code −5 %',
    alt: 'Story « −5 % avec mon code chez BodyStart », pot de whey',
    texte: `${MENTION}. −5 % chez BodyStart avec mon code [CODE], en boutique et en ligne.`,
    ligne: 1495,
  },
  {
    image: '/partenaires/story-2.jpg',
    nom: 'bodystart-story-2',
    titre: 'Un conseil au comptoir',
    alt: 'Story « Ta whey sans créatine ? », pot de créatine sur fond noir',
    texte: `${MENTION}. Tu hésites sur ta whey ou ta créatine ? Passe à Coignières, et −5 % avec [CODE].`,
    ligne: 1495,
  },
  {
    image: '/partenaires/story-3.jpg',
    nom: 'bodystart-story-3',
    titre: "Commande, passe, c'est prêt",
    alt: "Story « Commande. Passe. C'est prêt. », rayon de la boutique",
    texte: `${MENTION}. Tu commandes en ligne et tu retires tout de suite en boutique, −5 % avec [CODE].`,
    ligne: 1495,
  },
  {
    image: '/partenaires/story-4.jpg',
    nom: 'bodystart-story-4',
    titre: 'Ta whey à Coignières',
    alt: 'Story avec le rayon de la boutique de Coignières en plein écran',
    texte: `${MENTION}. Ta whey t'attend à la boutique de Coignières, avec conseil au comptoir et −5 % avec [CODE].`,
    ligne: 1475,
  },
  {
    image: '/partenaires/story-5.jpg',
    nom: 'bodystart-story-5',
    titre: 'Prise de masse',
    alt: 'Story « Prise de masse : on en parle ? », sac de gainer',
    texte: `${MENTION}. Tu galères à manger assez ? Demande-leur conseil à Coignières, −5 % avec [CODE].`,
    ligne: 1495,
  },
]

export const POSTS: Visuel[] = [
  {
    image: '/partenaires/post-1.jpg',
    nom: 'bodystart-post-1',
    titre: "Ta whey t'attend",
    alt: "Post « Ta whey t'attend chez BodyStart », pot de whey",
    texte: `${MENTION}.

Protéines, créatine, gainers : tout est en rayon chez BodyStart, à Coignières. Conseil au comptoir, retrait immédiat en boutique, ou livraison chez toi.

Les protéines contribuent à augmenter et à maintenir la masse musculaire. Ça complète tes repas, ça ne les remplace pas.

−5 % sur ta commande avec mon code [CODE], en boutique et sur bodystart-nutrition.fr.`,
  },
  {
    image: '/partenaires/post-2.jpg',
    nom: 'bodystart-post-2',
    titre: 'Whey et créatine',
    alt: 'Post « Whey + créatine : la base », pot de créatine',
    texte: `${MENTION}.

Whey + créatine : la base. La créatine augmente la performance physique lors d'exercices brefs et intenses, à partir de 3 g par jour.

−5 % avec mon code [CODE] chez BodyStart Nutrition, en boutique à Coignières ou sur bodystart-nutrition.fr.`,
  },
  {
    image: '/partenaires/post-3.jpg',
    nom: 'bodystart-post-3',
    titre: 'En ligne, retiré en boutique',
    alt: 'Post « Commande en ligne, retire à Coignières », rayon de la boutique',
    texte: `${MENTION}.

Commande sur bodystart-nutrition.fr, passe à Coignières, c'est prêt : retrait gratuit et immédiat aux heures d'ouverture. Ou livraison en point relais ou à domicile partout en France.

Boutique : 8 rue du Pont des Landes, du lundi au samedi, 11 h à 19 h. −5 % avec mon code [CODE].`,
  },
]

export const A_DIRE: string[] = [
  '−5 % chez BodyStart Nutrition avec mon code [CODE], en boutique à Coignières et sur bodystart-nutrition.fr.',
  "C'est là que j'achète ma whey. (seulement si c'est vrai)",
  "Tu commandes en ligne et tu retires en boutique tout de suite, aux heures d'ouverture.",
  'Ils te conseillent au comptoir selon ton objectif.',
  'Les protéines contribuent à augmenter et à maintenir la masse musculaire.',
  "La créatine augmente la performance physique lors d'exercices brefs et intenses, à partir de 3 g par jour.",
  'Boutique à Coignières, 8 rue du Pont des Landes, du lundi au samedi, 11 h à 19 h.',
  'Livraison en point relais ou à domicile partout en France.',
  'Nutrimuscle, DY Nutrition, PER4M, Eric Favre : il y a le choix en rayon.',
  'Ça complète mon alimentation, ça ne la remplace pas.',
  'Demande-leur conseil sur la dose qui te va.',
]

export const A_EVITER: [string, string][] = [
  [`Un contenu sans « ${MENTION} »`, 'Mention obligatoire (loi du 9 juin 2023), dès le début et visible tout du long. Taguer @bodystart_nutrition ne suffit pas.'],
  ["« Ça m'a fait prendre 5 kg de muscle en un mois »", 'Aucun résultat chiffré promis : c’est dans ton accord.'],
  ["« Ça soigne les douleurs, ça booste l'immunité »", 'Un complément ne prévient et ne soigne aucune maladie.'],
  ['« Le meilleur magasin de France », « les moins chers »', 'Impossible à prouver : publicité trompeuse.'],
  ['« Le pot est à 29,90 € »', 'Les prix changent : un prix écrit dans un post devient faux. Ton code suffit.'],
  ['Montrer ou citer un booster ou un brûleur de graisse', 'Interdit par ton accord.'],
  ["« Prends-en 3 doses par jour, plus c'est mieux »", 'On ne dépasse pas la dose indiquée sur le pot.'],
  ["« Pour les ados, c'est parfait »", 'Offre réservée aux adultes.'],
  ["« Je l'utilise depuis des années », si ce n'est pas vrai", 'Un faux témoignage est une pratique trompeuse.'],
  ["Le visage d'un client sans son accord écrit", "Droit à l'image."],
]

export const avecCode = (texte: string, code: string) => texte.replaceAll('[CODE]', code)

/** Cadre à remplir des stories, sur une image de 1080 × 1920. */
export const CADRE = { largeur: 1080, hauteur: 1920, gauche: 308, place: 664, taille: 70 }
