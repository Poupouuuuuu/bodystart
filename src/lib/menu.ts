// Menu des rayons (validé par l'utilisateur le 22/12/2026) : une seule liste
// pour l'en-tête (panneau « Rayons ») et le pied de page. Les adresses sont
// celles de lib/categories (import évité exprès : le registre embarque les
// textes complets des rayons, trop lourds dans le navigateur) ; la
// correspondance est contrôlée par menu.test.ts.

export interface LienMenu {
  label: string
  href: string
}

/** Les rayons, dans l'ordre du menu. */
export const RAYONS_MENU: LienMenu[] = [
  { label: 'Protéines', href: '/categories/proteines' },
  { label: 'Gainers', href: '/categories/gainers' },
  { label: 'Créatine', href: '/categories/creatine' },
  { label: 'Acides aminés', href: '/categories/acides-amines' },
  { label: 'Santé et bien-être', href: '/categories/sante' },
  { label: 'Barres et boissons', href: '/categories/barres-proteinees' },
  { label: 'Crème de riz et glucides', href: '/categories/glucides' },
  { label: 'Brûleurs', href: '/categories/bruleurs' },
  { label: 'Pré-workout', href: '/categories/pre-workout' },
  { label: 'Packs', href: '/packs' },
  { label: 'Tous les produits', href: '/products' },
]

/** Toujours visibles sur ordinateur, à côté du bouton « Rayons ». */
export const RAYONS_VISIBLES: LienMenu[] = [
  { label: 'Protéines', href: '/categories/proteines' },
  { label: 'Créatine', href: '/categories/creatine' },
  { label: 'Santé', href: '/categories/sante' },
  { label: 'Packs', href: '/packs' },
]

/** Shakers, sac, textile : en petit dans le menu, hors de la liste des rayons de compléments. */
export const ACCESSOIRES: LienMenu = { label: 'Shakers et accessoires', href: '/categories/accessoires' }

/** Dans le menu et dans la recherche (« cagnotte », « points »). */
export const LIEN_CAGNOTTE: LienMenu = { label: 'Ta cagnotte', href: '/cagnotte' }

export const LIEN_CARTE_CADEAU: LienMenu = {
  label: 'Carte cadeau',
  href: '/products/carte-cadeau-bodystart-nutrition',
}
