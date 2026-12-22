import { BODY_START_STORES } from '@/lib/shopify/types'
import { resumeHoraires } from '@/lib/store-hours'
import { GOOGLE_DIRECTIONS_URL, STORE } from '@/lib/store-info'

/**
 * Haut de l'accueil : les images qui défilent (modèle validé par l'utilisateur
 * le 22/12/2026). Photo, titre, texte, boutons et dates se changent ici, et
 * seulement ici. Six images au plus : au-delà, presque personne ne les voit.
 *
 * Pour en ajouter une : déposer dans public/accueil `heros-<cle>-large.webp` en
 * 3840 × 1200 et `heros-<cle>-tel.webp` en 810 × 1080, sous un nom nouveau
 * (l'ancien reste dans les caches), ajouter l'entrée, puis lancer
 * `node scripts/images-tailles.mjs`. Dans l'image large, le produit est centré à
 * 62 % de la largeur et tient entre 7 % et 68 % de la hauteur : le cadrage est
 * le même pour toutes.
 *
 * La première n'a pas de dates : elle porte le H1, avec la requête visée
 * (« Compléments alimentaires et nutrition sportive à Coignières »), quel que
 * soit le titre. Contrôlé par heros-accueil.test.ts.
 */
export interface DiapoAccueil {
  cle: string
  large: string
  telephone: string
  alt: string
  /** Une ligne par entrée. */
  titre: string[]
  /** Fin du H1, première image seulement. */
  h1?: string
  texte: string
  /** Ajoute la ligne « Fêtes » de lib/fermetures, quand il y en a une. */
  fetes?: boolean
  /** Un ou deux boutons, le premier en blanc. */
  boutons: { label: string; href: string }[]
  /** Heure de Paris, bornes incluses : « 2027-01-04 » ou « 2027-01-04 18:00 ». */
  du?: string
  au?: string
}

const boutique = BODY_START_STORES.find((s) => s.isActive)

export const DIAPOS: DiapoAccueil[] = [
  {
    cle: 'whey',
    large: '/accueil/heros-whey-large.webp',
    telephone: '/accueil/heros-whey-tel.webp',
    alt: 'Pot de whey Protimuscle chocolat posé sur une pierre noire, avec du chocolat et du cacao',
    titre: ['Whey.', 'Créatine.', 'Gainers.'],
    h1: 'Compléments alimentaires et nutrition sportive à Coignières.',
    texte: 'Retrait en boutique ou livraison.',
    boutons: [
      { label: 'Voir les produits', href: '/products' },
      { label: 'Aide-moi à choisir', href: '/conseil' },
    ],
  },
  {
    cle: 'creatine',
    large: '/accueil/heros-creatine-large.webp',
    telephone: '/accueil/heros-creatine-tel.webp',
    alt: 'Pot de créatine Dedicated de 500 g posé sur une pierre noire, avec de la poudre blanche',
    titre: ['Créatine.'],
    // Vérifié dans Shopify le 22/12/2026 : 130 pots en 90 jours, 24 pour la suivante.
    texte: 'Notre créatine la plus vendue : 500 g, 100 doses.',
    boutons: [{ label: 'Voir la créatine', href: '/products/dedicated-nutrition-micronized-creatine-monohydrate' }],
  },
  {
    cle: 'masse',
    large: '/accueil/heros-masse-large.webp',
    telephone: '/accueil/heros-masse-tel.webp',
    alt: 'Sac de gainer Mutant Mass posé sur une pierre noire, avec des flocons d’avoine et du caramel',
    titre: ['Prise', 'de masse.'],
    texte: 'Des gainers de 2,27 à 6,8 kg, pour ceux qui ont du mal à prendre du poids.',
    boutons: [{ label: 'Voir les gainers', href: '/products?cat=proteines&tag=gainer' }],
  },
  {
    cle: 'collagene',
    large: '/accueil/heros-collagene-large.webp',
    telephone: '/accueil/heros-collagene-tel.webp',
    alt: 'Pot de collagène Osavi cerise-fraise posé sur une ardoise, avec des fraises',
    titre: ['Collagène.'],
    texte: '20 g de collagène type I et III par dose. Cerise-fraise ou pomme.',
    boutons: [{ label: 'Voir le collagène', href: '/products/collagene-hydrolyse-osavi-type-i-iii-poudre-660-g' }],
  },
  {
    cle: 'boutique',
    large: '/accueil/heros-boutique-large.webp',
    telephone: '/accueil/heros-boutique-tel.webp',
    alt: 'Rayon whey isolate de la boutique BodyStart à Coignières',
    titre: ['Viens', 'nous voir.'],
    texte: `${STORE.streetAddress}, ${STORE.locality}. ${resumeHoraires(boutique?.hours ?? [])[0]}.`,
    fetes: true,
    boutons: [
      { label: 'Voir la boutique', href: '/stores' },
      { label: 'Itinéraire', href: GOOGLE_DIRECTIONS_URL },
    ],
  },
]

/** « 2027-01-04 18:05 », heure de Paris. */
function minuteDeParis(now: Date): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now)
}

/** Images à afficher à `now`, dans l'ordre. */
export function diaposVisibles(now: Date, diapos: DiapoAccueil[] = DIAPOS): DiapoAccueil[] {
  const t = minuteDeParis(now)
  return diapos.filter((d) => (!d.du || t.slice(0, d.du.length) >= d.du) && (!d.au || t.slice(0, d.au.length) <= d.au))
}
