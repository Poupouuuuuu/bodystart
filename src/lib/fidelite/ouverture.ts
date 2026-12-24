// Interrupteur de la nouvelle cagnotte (règle du 22/12/2026), ouverte sur
// l'accord écrit de l'utilisateur. L'éteindre d'urgence : false,
// et Gestion coupe BON5, BON10 et BON20 dans Shopify au même moment. Une vente
// faite pendant la coupure n'est pas créditée.
const OUVERTE = true

/** Ouverture au public, 11 h 58 à Paris : une vente d'avant ne compte jamais. */
export const OUVERTE_LE = '2026-12-23T10:58:00Z'

export const CAGNOTTE_OUVERTE = OUVERTE || process.env.NEXT_PUBLIC_CAGNOTTE_OUVERTE === '1'
