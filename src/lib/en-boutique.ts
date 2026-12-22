import { motsRecherche } from './recherche'

// Bloc « en boutique » : une partie des boosters, brûleurs et pré-workouts n'est
// vendue qu'au comptoir. Demande de Gestion du 22/12/2026, texte d'Agent Digital.
// Sous la grille de Santé et de Brûleurs, et dans la recherche. Pas sur l'accueil,
// ni sur Pré-workout, qui a son encadré (`enBoutique` dans lib/categories).
export const AUTRES_EN_BOUTIQUE = {
  titre: "D'autres boosters, brûleurs et pré-workouts en boutique",
  texte:
    'On garde une partie de la gamme au comptoir, pour te conseiller en direct. Passe nous voir au 8 Rue du Pont des Landes, Coignières (78), du lundi au samedi, 11 h à 19 h.',
  bouton: "Voir l'adresse et les horaires",
}

/** Rayons qui portent le bloc sous leur grille. */
export const RAYONS_AVEC_BLOC = ['sante', 'bruleurs']

// « workout » : « pre workouts » au pluriel n'est pas regroupé par la recherche.
const MOTS_DU_BLOC = new Set(['booster', 'bruleur', 'preworkout', 'workout'])

/** La recherche porte sur un booster, un brûleur ou un pré-workout. */
export function rechercheEnBoutique(q: string): boolean {
  return motsRecherche(q).some((m) => MOTS_DU_BLOC.has(m))
}
