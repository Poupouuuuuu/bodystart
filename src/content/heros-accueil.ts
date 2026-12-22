/**
 * Grande image de l'accueil : la photo, son titre et son bouton se changent ici,
 * et seulement ici. Une image à la fois, pas de carrousel (Gestion, 22/12/2026).
 *
 * Pour en changer : déposer les deux cadrages dans public/accueil sous un nom
 * nouveau (l'ancien reste dans les caches), `heros-…-large.webp` en 3840 × 1200
 * et `heros-…-tel.webp` en 810 × 1080, modifier HEROS, puis lancer
 * `node scripts/images-tailles.mjs`. La requête visée (« Compléments alimentaires
 * et nutrition sportive à Coignières ») reste dans le H1, quel que soit le titre.
 *
 * Ordinateur et tablette : l'image est recadrée autour de `centre`. Le produit
 * doit tenir entre 14 % et 71 % de sa hauteur pour rester entier.
 */
export interface HerosAccueil {
  large: string
  /** Centre du produit dans l'image large, en % (object-position). */
  centre: string
  telephone: string
  alt: string
  /** Une ligne par entrée ; sur téléphone, seule la dernière va à la ligne. */
  titre: string[]
  phrase: string
  /** Bouton blanc. Le second, « Aide-moi à choisir », ne change pas. */
  bouton: { label: string; href: string }
}

export const HEROS: HerosAccueil = {
  large: '/accueil/heros-chocolat-large.webp',
  centre: '62% 43%',
  telephone: '/accueil/heros-tel.webp',
  alt: 'Pot de whey Protimuscle chocolat posé sur une pierre noire, avec du chocolat et du cacao',
  titre: ['Whey.', 'Créatine.', 'Gainers.'],
  phrase: 'Retrait en boutique ou livraison.',
  bouton: { label: 'Voir les produits', href: '/products' },
}
