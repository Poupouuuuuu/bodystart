// Cagnotte dans le panier : messages en français (E5, 01/12/2026).
//
// Avant : le client voyait le texte brut de Shopify (« [updateCartDiscountCodes]
// … »), le texte technique de la route (validation Zod, erreur de base de
// données), ou « Impossible d'appliquer ta cagnotte » sans la raison ; un
// code accepté par Shopify mais non applicable (non cumulable avec une autre
// remise du panier) s'affichait « Cagnotte appliquée » sans rien déduire.
//
// Pur. Testé dans cagnotte-panier.test.ts.

import { REDEEM_CART_CAP_RATIO, REDEEM_MIN_BALANCE_CENTS } from '@/lib/loyalty/calculate'

const TELEPHONE = '07 61 84 75 80'

export function formatEurosCentimes(cents: number): string {
  return (
    (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'
  )
}

/** « 20 € » pour un montant rond, « 12,50 € » sinon. */
export function formatEurosCourt(cents: number): string {
  return cents % 100 === 0 ? `${cents / 100} €` : formatEurosCentimes(cents)
}

/** Seuil et plafond lus dans la configuration du programme (lib/loyalty/calculate). */
export const SEUIL_CAGNOTTE = formatEurosCourt(REDEEM_MIN_BALANCE_CENTS)
export const PLAFOND_CAGNOTTE = `${Math.round(REDEEM_CART_CAP_RATIO * 100)} %`

export const MESSAGES_CAGNOTTE = {
  connexion: 'Ta session a expiré. Reconnecte-toi pour utiliser ta cagnotte.',
  programmeInactif: "Active d'abord le programme fidélité dans ton compte.",
  tropDeDemandes: 'Trop de demandes en peu de temps. Réessaie dans une minute.',
  soldeInsuffisant: `Ta cagnotte est utilisable à partir de ${SEUIL_CAGNOTTE}.`,
  montantInvalide: 'Choisis un montant avec le curseur.',
  panierInvalide: 'Ton panier vient de changer. Ferme-le, rouvre-le et réessaie.',
  reservationImpossible: `Ta cagnotte n'a pas pu être préparée. Réessaie dans un instant, ou appelle-nous au ${TELEPHONE}.`,
  ajoutImpossible: "Ta cagnotte n'a pas pu s'ajouter au panier. Réessaie dans un instant. Ton solde n'a pas bougé.",
  nonApplicable:
    "Ta cagnotte ne s'applique pas à ce panier : elle ne se cumule pas avec certaines remises. Ton solde n'a pas bougé.",
  retraitImpossible: "La cagnotte n'a pas pu être retirée. Réessaie dans un instant.",
  reseau: 'Problème de connexion. Vérifie ton réseau et réessaie.',
} as const

export function messagePlafond(maxCents: number): string {
  return maxCents > 0
    ? `Tu peux utiliser au plus ${formatEurosCentimes(maxCents)} sur ce panier (${PLAFOND_CAGNOTTE} du montant).`
    : 'Ce panier est trop petit pour utiliser ta cagnotte.'
}

/**
 * Message à afficher pour un refus de /api/loyalty/me/redeem-online.
 * Jamais le champ `detail` de la réponse (texte technique).
 */
export function messageRefusCagnotte(status: number, reponse: unknown): string {
  const r = (reponse && typeof reponse === 'object' ? reponse : {}) as {
    error?: unknown
    reason?: unknown
    maxAllowedCents?: unknown
  }
  if (status === 401 || r.error === 'unauthorized') return MESSAGES_CAGNOTTE.connexion
  if (status === 403 || r.error === 'not_enrolled') return MESSAGES_CAGNOTTE.programmeInactif
  if (status === 429 || r.error === 'rate_limited') return MESSAGES_CAGNOTTE.tropDeDemandes
  if (r.error === 'validation_failed') {
    switch (r.reason) {
      case 'insufficient_balance':
        return MESSAGES_CAGNOTTE.soldeInsuffisant
      case 'above_cap':
        return messagePlafond(typeof r.maxAllowedCents === 'number' ? r.maxAllowedCents : 0)
      case 'invalid_cart':
        return MESSAGES_CAGNOTTE.panierInvalide
      case 'invalid_request':
        return MESSAGES_CAGNOTTE.montantInvalide
    }
  }
  if (r.error === 'invalid_body') return MESSAGES_CAGNOTTE.panierInvalide
  return MESSAGES_CAGNOTTE.reservationImpossible
}

/** Code de cagnotte présent dans le panier mais refusé par Shopify (non cumulable…). */
export function codeNonApplicable(
  codes: readonly { code: string; applicable: boolean }[] | null | undefined,
  code: string
): boolean {
  return (codes ?? []).some((c) => c.code === code && c.applicable === false)
}
