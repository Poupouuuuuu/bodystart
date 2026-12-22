// Carte cadeau vendue sur le site (décision du 21/12/2026, Claude Gestion et
// Digital). Un produit est une carte cadeau quand Shopify le dit
// (Product.isGiftCard), jamais d'après son nom, son type ou son handle.
//
// Règles :
// - une seule carte par commande, quantité 1 : 100 € au plus, la carte la plus
//   chère. En choisir une autre remplace celle du panier. Le site l'applique,
//   Shopify non : l'API Storefront accepte plusieurs cartes ;
// - la carte n'est ni livrée ni retirée (code envoyé par e-mail) : elle ne
//   compte pas dans la barre de livraison offerte. Shopify ne la compte pas non
//   plus dans le sous-total transmis aux tarifs de livraison ;
// - les remises ne s'appliquent pas à une carte (mesuré le 19/12/2026 :
//   BODYSTART15 retire 15 % des produits seulement). La cagnotte se calcule
//   donc hors carte, sinon le client serait débité de plus que sa remise ;
// - pas de commission parrain ni ambassadeur sur une carte : elle est versée
//   quand la carte paie des produits (lib/loyalty/parse-shopify-order).
//
// Pur, sans réseau. Testé dans carte-cadeau.test.ts.

import type { ShopifyCart } from '@/lib/shopify/types'

type Ligne = ShopifyCart['lines']['nodes'][number]

export const MESSAGES_CARTE_CADEAU = {
  remplacee: 'Une seule carte cadeau par commande\u00a0: la nouvelle remplace l\u2019ancienne.',
  dejaLa: 'Cette carte cadeau est déjà dans ton panier (une seule par commande).',
} as const

/**
 * Validité affichée au client avant l'achat (décidée par le gérant, 21/12/2026).
 * Doit rester égale à l'expiration réglée dans l'admin Shopify, qui seule fait foi.
 */
export const VALIDITE_CARTE = '12\u00a0mois après l\u2019achat'

/** Phrase du panier, sous le bouton de paiement (texte validé par Digital le 21/12/2026). */
export const PHRASE_CODE_CARTE = 'Carte cadeau\u00a0? Tu taperas son code à l\u2019étape du paiement.'

export function estCarteCadeau(p: { isGiftCard?: boolean | null } | null | undefined): boolean {
  return p?.isGiftCard === true
}

export const estLigneCarte = (l: Ligne) => estCarteCadeau(l.merchandise.product)

const arrondi = (n: number) => Math.round(n * 100) / 100

/** Sous-total du panier sans les cartes cadeaux, en euros. */
export function sousTotalHorsCarte(cart: ShopifyCart | null | undefined): number {
  if (!cart) return 0
  const cartes = cart.lines.nodes.filter(estLigneCarte).reduce((s, l) => s + Number(l.cost.totalAmount.amount), 0)
  return arrondi(Math.max(0, Number(cart.cost.subtotalAmount.amount) - cartes))
}

export function contientCarte(cart: ShopifyCart | null | undefined): boolean {
  return (cart?.lines.nodes ?? []).some(estLigneCarte)
}

/** Le panier ne contient que des cartes cadeaux : ni livraison, ni retrait. */
export function panierCarteSeule(cart: ShopifyCart | null | undefined): boolean {
  const lignes = cart?.lines.nodes ?? []
  return lignes.length > 0 && lignes.every(estLigneCarte)
}

export interface PlanUneCarte {
  /** Lignes de carte à retirer. */
  retirer: string[]
  /** Ligne gardée à ramener à 1, si sa quantité est plus haute. */
  ramenerA1: string | null
}

/**
 * Ce qu'il faut changer pour ne garder qu'une carte cadeau, quantité 1 ; null
 * si le panier est déjà bon. La carte gardée est la dernière demandée
 * (`ajoutes` : variantes que le client vient d'ajouter), sinon la plus chère.
 */
export function planUneCarte(cart: ShopifyCart, ajoutes: string[] = []): PlanUneCarte | null {
  const cartes = cart.lines.nodes.filter(estLigneCarte)
  if (cartes.length === 0) return null
  const demandee = [...ajoutes].reverse().flatMap((id) => cartes.filter((l) => l.merchandise.id === id))[0]
  const gardee =
    demandee ??
    cartes.reduce((a, b) => (Number(b.merchandise.price.amount) > Number(a.merchandise.price.amount) ? b : a))
  const retirer = cartes.filter((l) => l.id !== gardee.id).map((l) => l.id)
  const ramenerA1 = gardee.quantity > 1 ? gardee.id : null
  return retirer.length || ramenerA1 ? { retirer, ramenerA1 } : null
}
