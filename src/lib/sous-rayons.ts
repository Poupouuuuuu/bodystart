/**
 * Pages d'une famille de protéines (/categories/gainers, clear-whey,
 * whey-isolate), textes validés par Gestion le 22/12/2026. Une page de rayon
 * sert à acheter ; la question de fond reste dans le guide lié.
 *
 * Aucun prix, aucune valeur et aucun nombre de produits ici : le tableau et les
 * noms « en stock » viennent des fiches Shopify (lib/comparatif). Même taxonomie
 * que la pastille du rayon Protéines (lib/sous-categories).
 *
 * `/products?cat=proteines&tag=gainer` reste le filtre du catalogue, avec
 * l'adresse canonique /products : rediriger sortirait de sa liste un client qui
 * recharge la page ou change de tri. Les liens du site mènent ici.
 */
import type { SOUS_CATEGORIES } from './sous-categories'

type Famille = (typeof SOUS_CATEGORIES)['proteines'][number]['key']

export interface SousRayon {
  slug: string
  /** Pastille du rayon Protéines : seuls ses produits sont sur la page. */
  famille: Famille
  label: string
  /** « nos gainers » : phrases sur le stock. */
  pluriel: string
  /** Title complet, sans suffixe ajouté (≤ 60 car.). */
  metaTitle: string
  /** Description ≤ 155 car. ; `noms` : produits en stock, retirés un à un s'ils ne tiennent pas. */
  metaDescription: { avecNoms?: string; debut: string; fin: string }
  /** Noms courts pour la description, à la place du nom de la carte. */
  nomsCourts?: Record<string, string>
  h1: string
  /** Réponse directe, sous le titre. */
  definition: string
  /** Base du tableau : la dose de chaque fiche, ou 30 g de poudre pour toutes. */
  base: 'dose' | '30g'
  /** Colonne « Prix pour 1 000 kcal », sur laquelle le tableau est trié. */
  energie?: boolean
  /** « comparés dose par dose », après « Voici nos … en stock à Coignières, ». */
  comparaison: string
  /** Fiches laissées hors du tableau (elles restent dans la grille). */
  horsTableau?: string[]
  /** Précision sous le nom, tirée de la composition de la fiche. */
  mentions?: Record<string, string>
  /** Phrases sous le tableau, affichées si le produit y est. */
  notes?: { handle: string; texte: string }[]
  faq: { q: string; a: string; lien?: { href: string; label: string } }[]
  guides: { slug: string; label: string }[]
}

export const SOUS_RAYONS: SousRayon[] = [
  {
    slug: 'gainers',
    famille: 'gainer',
    label: 'Gainers',
    pluriel: 'nos gainers',
    metaTitle: 'Gainer prise de masse : nos gainers en stock | BodyStart',
    metaDescription: {
      avecNoms: 'Gainers en stock à Coignières : ',
      debut: 'Gainers à Coignières.',
      fin: 'Protéines, calories et prix par dose comparés. Retrait immédiat.',
    },
    nomsCourts: {
      'metabolic-mass-gainer-6-kg': 'Metabolic Mass',
      'game-changer-mass-gainer-3-kg': 'Game Changer',
      'critical-mass-gainer-6-kg': 'Critical Mass',
    },
    h1: 'Gainers pour la prise de masse',
    definition:
      "Un gainer est une poudre qui apporte des protéines et beaucoup de glucides, pour ajouter facilement environ 600 à 1\u00a0100\u00a0kcal à ta journée quand tu n'arrives pas à manger assez.",
    base: 'dose',
    energie: true,
    comparaison: 'comparés dose par dose',
    // Décision de Gestion du 22/12/2026.
    horsTableau: ['critical-mass-gainer-6-kg'],
    faq: [
      {
        q: 'Gainer ou whey ?',
        a: "Whey si tu manges déjà assez, gainer si tu n'arrives pas à atteindre tes calories.",
        lien: { href: '/blog/gainer-prise-de-masse-comment-choisir', label: 'Le guide : pour qui, et comment le choisir' },
      },
      {
        q: 'Quand prendre un gainer ?',
        a: "Entre les repas ou après la séance, quand c'est le plus facile pour toi : c'est le total de la journée qui compte.",
      },
      {
        q: 'Un gainer fait-il prendre du gras ?',
        a: "Un gainer apporte des calories ; s'il dépasse tes besoins, l'excédent est stocké. Commence par une demi-dose.",
      },
      {
        q: 'Lequel pour débuter ?',
        a: 'Le moins calorique par dose, une demi-dose au début ; viens en parler au comptoir.',
      },
    ],
    guides: [
      { slug: 'gainer-prise-de-masse-comment-choisir', label: 'Gainer : pour qui et comment le choisir ?' },
      { slug: 'prise-de-masse-complements-et-organisation', label: 'Prise de masse : comment s’organiser ?' },
    ],
  },
  {
    slug: 'clear-whey',
    famille: 'clear-whey',
    label: 'Clear whey',
    pluriel: 'nos clear whey',
    metaTitle: 'Clear whey : protéine claire et fruitée | BodyStart',
    metaDescription: {
      debut: 'Clear whey à Coignières : une protéine qui se boit comme un jus, légère et fruitée.',
      fin: 'Protéines par dose et prix comparés. Retrait immédiat.',
    },
    h1: 'Clear whey, la protéine qui se boit comme un jus',
    definition:
      "Une clear whey est une isolate de whey traitée pour donner une boisson claire et fruitée, sans le côté lacté d'un shake classique.",
    base: 'dose',
    comparaison: 'comparées dose par dose',
    mentions: { 'clear-fusion-proteine-claire-amp-collagene': 'surtout du collagène' },
    notes: [
      {
        handle: 'clear-fusion-proteine-claire-amp-collagene',
        texte: 'La Clear Fusion contient surtout du collagène : elle ne se compare pas gramme pour gramme à une isolate.',
      },
    ],
    faq: [
      {
        q: 'Clear whey ou whey classique ?',
        a: 'Même protéine de lait, texture différente : la clear se boit fraîche et légère, la whey classique est crémeuse.',
      },
      {
        q: 'Comment la préparer ?',
        // Fiches : 250 à 300 ml et 3 minutes (Allnutrition), 350 à 400 ml et 1 minute (Clear Fusion).
        a: "Dans 250 à 400\u00a0ml d'eau froide selon le produit ; secoue, puis laisse retomber la mousse 1 à 3 minutes.",
      },
      { q: 'Contient-elle du lactose ?', a: "Très peu, mais pas zéro : c'est une protéine de lait." },
      { q: 'Quand la boire ?', a: 'Après la séance ou en collation, comme une whey.' },
    ],
    guides: [
      { slug: 'clear-whey-c-est-quoi', label: "Clear whey : c'est quoi, laquelle choisir ?" },
      { slug: 'whey-ou-isolate-quelle-difference', label: 'Whey ou isolate : quelle différence ?' },
      { slug: 'quand-prendre-sa-whey', label: 'Quand prendre sa whey ?' },
    ],
  },
  {
    slug: 'whey-isolate',
    famille: 'isolate',
    label: 'Whey isolate',
    pluriel: 'nos isolates',
    metaTitle: 'Whey isolate : nos isolates en stock | BodyStart',
    metaDescription: {
      avecNoms: 'Whey isolate en stock à Coignières : ',
      debut: 'Whey isolate à Coignières.',
      fin: 'Protéines et prix pour 30 g comparés. Retrait immédiat.',
    },
    nomsCourts: {
      'iso-zero-100-whey': 'Iso Zero',
      'isolate-zero-per4m-whey-isolate': 'PER4M',
      'sub-zero-corgenic-1-kg': 'Sub Zero',
    },
    h1: 'Whey isolate',
    definition:
      "L'isolate est une whey filtrée plus finement : environ 80 à 90 % de protéines et très peu de lactose.",
    base: '30g',
    comparaison: 'comparées pour 30\u00a0g de poudre',
    // Compositions relues dans Shopify le 22/12/2026, Iso Zero sur le pot le 24/12 (PER4M : 100 % isolat, rien à préciser).
    mentions: {
      'sub-zero-corgenic-1-kg': 'à base d’isolat',
      'iso-zero-100-whey': '65 % d’isolat, 32 % de concentré',
      'native-iso-blend': 'isolats de whey et de lait',
    },
    faq: [
      {
        q: 'Whey ou isolate ?',
        a: "L'isolate contient plus de protéines et moins de lactose, la whey classique coûte moins cher.",
        lien: { href: '/blog/whey-ou-isolate-quelle-difference', label: 'Le guide : quelle différence ?' },
      },
      {
        q: "L'isolate est-elle sans lactose ?",
        // Les fiches donnent les sucres, pas le lactose : aucun chiffre à annoncer.
        a: "Presque : la filtration en retire l'essentiel, pas la totalité. Si tu le digères mal, demande-nous conseil au comptoir.",
      },
      { q: 'Pourquoi plus chère ?', a: 'La filtration en plus coûte.' },
      { q: 'Pour la sèche ?', a: "Utile parce qu'elle apporte presque uniquement des protéines." },
    ],
    guides: [
      { slug: 'whey-ou-isolate-quelle-difference', label: 'Whey ou isolate : quelle différence ?' },
      { slug: 'comment-faire-une-seche', label: 'Comment faire une sèche : le guide complet' },
    ],
  },
]

export const getSousRayon = (slug: string): SousRayon | undefined => SOUS_RAYONS.find((s) => s.slug === slug)

/** Title : « en stock » seulement quand c'est vrai. */
export const titreSousRayon = (s: SousRayon, enStock: number) => (enStock ? s.metaTitle : `${s.h1} | BodyStart`)

const MAX_DESCRIPTION = 155

/**
 * Description de la page : cite les produits en stock, autant qu'il en tient.
 * Sans tableau (`comparable` faux), elle ne promet pas de comparaison.
 */
export function descriptionSousRayon(s: SousRayon, nomsEnStock: string[], comparable = true): string {
  const { avecNoms, debut } = s.metaDescription
  const fin = comparable ? s.metaDescription.fin : 'Conseil gratuit, retrait immédiat.'
  if (avecNoms) {
    for (let n = nomsEnStock.length; n > 0; n--) {
      const texte = `${avecNoms}${nomsEnStock.slice(0, n).join(', ')}. ${fin}`
      if ([...texte].length <= MAX_DESCRIPTION) return texte
    }
  }
  return `${debut} ${fin}`
}
