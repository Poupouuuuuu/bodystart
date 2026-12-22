// Connexion par code reçu par e-mail (Customer Account API de Shopify).
//
// L'identifiant ci-dessous vient de l'admin Shopify : Headless > vitrine du
// site > Customer Account API. Il est public (visible dans l'adresse de
// connexion). VIDE : le site garde la connexion par mot de passe. C'est aussi
// le retour en arrière : le vider suffit.
const IDENTIFIANT = '55d97b28-87a0-4b9f-9d5d-9f88da7d71bf'

export const CLIENT_CONNEXION = process.env.NEXT_PUBLIC_CONNEXION_CODE_CLIENT || IDENTIFIANT
export const CONNEXION_PAR_CODE = CLIENT_CONNEXION !== ''

/** Cookie lisible par la page, sans secret : évite un appel pour les visiteurs non connectés. */
export const COOKIE_CONNECTE = 'bs-connecte'
