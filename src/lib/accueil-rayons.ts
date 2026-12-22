// « Les plus vendus » et ses onglets sur l'accueil (refonte 2027, maquette
// validée par l'utilisateur le 22/12/2026).
//
// - Premier onglet : les produits réellement les plus vendus (classement de
//   Shopify, caisse comprise). Le titre l'annonce, donc pas la liste choisie à
//   la main des vedettes (lib/vedettes).
// - Onglets par famille : vedettes de Gestion d'abord, puis catalogue trié par
//   ventes, même ordre que /products.
//
// Pur, sans réseau. Testé dans accueil-rayons.test.ts.

import { vedettesDabord } from '@/lib/catalogue'
import { familyOf, isAutoPromotable, type Family } from '@/lib/merchandising'
import type { LienMenu } from '@/lib/menu'
import { horsAccueil } from '@/lib/vedettes'

export type CleOnglet = 'proteines' | 'creatine' | 'masse' | 'collations'

export interface Onglet {
  cle: CleOnglet
  label: string
  familles: Family[]
  /** Sous la grille. Un onglet qui réunit deux rayons du site donne les deux liens. */
  liens: LienMenu[]
}

/** Produits par onglet : deux rangées sur ordinateur, quatre sur téléphone. */
export const PAR_ONGLET = 8

export const ONGLETS: Onglet[] = [
  {
    cle: 'proteines',
    label: 'Protéines',
    familles: ['proteine'],
    liens: [{ label: 'Voir toutes les protéines', href: '/categories/proteines' }],
  },
  {
    cle: 'creatine',
    label: 'Créatine et acides aminés',
    familles: ['creatine', 'acides-amines'],
    liens: [
      { label: 'Voir la créatine', href: '/categories/creatine' },
      { label: 'Voir les acides aminés', href: '/categories/acides-amines' },
    ],
  },
  {
    cle: 'masse',
    label: 'Prise de masse',
    familles: ['gainer', 'glucides'],
    liens: [
      { label: 'Voir les gainers', href: '/products?cat=proteines&tag=gainer' },
      { label: 'Voir la crème de riz et les glucides', href: '/categories/glucides' },
    ],
  },
  {
    cle: 'collations',
    label: 'Barres et boissons',
    familles: ['collation', 'boisson'],
    liens: [{ label: 'Voir les barres et boissons', href: '/categories/barres-proteinees' }],
  },
]

interface Produit {
  handle: string
  vendor?: string | null
  productType?: string | null
  tags?: string[] | null
  availableForSale?: boolean
  isGiftCard?: boolean | null
  carte?: { epuise?: true } | null
}

/**
 * Peut paraître sur l'accueil : en stock, pas OstroVit, pas une carte cadeau.
 * Les marques écartées des blocs automatiques (lib/merchandising) n'y sont que
 * si Gestion les a choisies dans les vedettes.
 */
function presentable(p: Produit, choisis: Set<string>): boolean {
  return (
    p.availableForSale !== false &&
    !p.carte?.epuise &&
    !horsAccueil(p) &&
    !p.isGiftCard &&
    (isAutoPromotable(p) || choisis.has(p.handle))
  )
}

const FAMILLES_HORS_VENTES: Family[] = ['pack', 'shaker', 'accessoire', 'autre']
/** Petits prix pris au comptoir : gardés s'ils sont dans les plus vendus, mais après les pots (maquette). */
const FAMILLES_EN_FIN: Family[] = ['collation', 'boisson']

/** Les `places` produits les plus vendus, hors packs et accessoires ; barres et boissons en fin de rangée. */
export function plusVendus<T extends Produit>(parVentes: T[], vedettes: readonly string[], places = PAR_ONGLET): T[] {
  const choisis = new Set(vedettes)
  const liste = parVentes
    .filter((p) => presentable(p, choisis) && !FAMILLES_HORS_VENTES.includes(familyOf(p)))
    .slice(0, places)
  const enFin = (p: T) => FAMILLES_EN_FIN.includes(familyOf(p))
  return [...liste.filter((p) => !enFin(p)), ...liste.filter(enFin)]
}

/** Produits de chaque onglet : vedettes de Gestion d'abord, puis par ventes. */
export function produitsParOnglet<T extends Produit>(
  parVentes: T[],
  vedettes: readonly string[]
): Record<CleOnglet, T[]> {
  const choisis = new Set(vedettes)
  const presentables = vedettesDabord(parVentes, vedettes).filter((p) => presentable(p, choisis))
  return Object.fromEntries(
    ONGLETS.map((o) => [o.cle, presentables.filter((p) => o.familles.includes(familyOf(p))).slice(0, PAR_ONGLET)])
  ) as Record<CleOnglet, T[]>
}
