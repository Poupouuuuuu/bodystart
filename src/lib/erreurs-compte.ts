// Connexion et inscription : messages en français (27/11/2026).
//
// Avant : une exception (réseau, limite Shopify) laissait le bouton figé sur
// « Connexion… », et l'inscription affichait le texte brut de Shopify
// (anglais, ou phrase technique). Ici, la traduction des customerUserErrors
// à partir de leur `code` (CustomerErrorCode, Storefront 2026-10), testée
// dans erreurs-compte.test.ts.

export interface ErreurClientShopify {
  code?: string | null
  field?: string[] | null
  message?: string
}

const TELEPHONE = '07 61 84 75 80'

/** Longueur d'un nouveau mot de passe (Gestion, 22/12/2026). Shopify en accepte 5 : les anciens restent valables. */
export const MOT_DE_PASSE_MIN = 8

export const MESSAGES_COMPTE = {
  connexionImpossible: 'Connexion impossible pour le moment. Vérifie ta connexion et réessaie.',
  identifiantsIncorrects: 'E-mail ou mot de passe incorrect.',
  inscriptionImpossible: 'Inscription impossible pour le moment. Vérifie ta connexion et réessaie.',
  inscriptionGenerique: "L'inscription n'a pas marché. Vérifie tes informations et réessaie.",
  emailPris: "Un compte existe déjà avec cet e-mail. Connecte-toi, ou réinitialise ton mot de passe si tu l'as oublié.",
  emailInvalide: "Cette adresse e-mail n'est pas valide.",
  emailDomaine: "Cette adresse e-mail n'est pas valide. Vérifie ce qui suit le @.",
  emailVide: 'Entre ton adresse e-mail.',
  motDePasseCourt: `Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`,
  motDePasseLong: 'Le mot de passe est trop long : 40 caractères au plus.',
  motDePasseEspace: 'Le mot de passe ne doit pas commencer ni finir par une espace.',
  motDePasseVide: 'Choisis un mot de passe.',
  nomVide: 'Le prénom et le nom sont obligatoires.',
  champTropLong: 'Un des champs est trop long.',
  nomLien: 'Le prénom et le nom ne peuvent contenir ni lien ni balise.',
  activationEnvoyee:
    "Tu es déjà client chez nous : on vient de t'envoyer un e-mail pour activer ton compte. Ouvre-le pour choisir ton mot de passe.",
  compteDesactive: `Ce compte n'est pas encore activé. Ouvre l'e-mail d'activation qu'on t'a envoyé, ou appelle-nous au ${TELEPHONE}.`,
  // Mot de passe oublié (customerRecover) et nouveau mot de passe
  // (customerResetByUrl, customerActivateByUrl), 01/12/2026.
  recuperationImpossible: `L'e-mail n'est pas parti. Réessaie dans quelques minutes, ou appelle-nous au ${TELEPHONE}.`,
  tropDeDemandes: 'Trop de demandes en peu de temps. Réessaie dans quelques minutes.',
  lienExpire: "Ce lien n'est plus valable (il a déjà servi ou il a expiré). Demande un nouveau lien.",
  compteDejaActive: 'Ton compte est déjà activé : connecte-toi avec ton mot de passe.',
  motDePasseRefuse: "Ce mot de passe n'est pas accepté. Choisis-en un autre.",
  motsDePasseDifferents: 'Les deux mots de passe ne sont pas identiques.',
  nouveauMotDePasseImpossible: `Le mot de passe n'a pas pu être enregistré. Réessaie, ou appelle-nous au ${TELEPHONE}.`,
} as const

function champ(e: ErreurClientShopify): string {
  const f = e.field ?? []
  return f[f.length - 1] ?? ''
}

/** Une erreur d'inscription traduite (null si le code est inconnu). */
function messageInscription(e: ErreurClientShopify): string | null {
  const c = champ(e)
  const nom = c === 'firstName' || c === 'lastName'
  switch (e.code) {
    case 'TAKEN':
      return MESSAGES_COMPTE.emailPris
    case 'INVALID':
      return c === 'password' ? null : MESSAGES_COMPTE.emailInvalide
    case 'BAD_DOMAIN':
      return MESSAGES_COMPTE.emailDomaine
    case 'TOO_SHORT':
      return c === 'password' ? MESSAGES_COMPTE.motDePasseCourt : null
    case 'TOO_LONG':
      return c === 'password' ? MESSAGES_COMPTE.motDePasseLong : MESSAGES_COMPTE.champTropLong
    case 'PASSWORD_STARTS_OR_ENDS_WITH_WHITESPACE':
      return MESSAGES_COMPTE.motDePasseEspace
    case 'BLANK':
      if (c === 'email') return MESSAGES_COMPTE.emailVide
      if (c === 'password') return MESSAGES_COMPTE.motDePasseVide
      return nom ? MESSAGES_COMPTE.nomVide : null
    case 'CONTAINS_HTML_TAGS':
    case 'CONTAINS_URL':
      return MESSAGES_COMPTE.nomLien
    // Client déjà connu de la boutique (caisse, newsletter) sans compte en
    // ligne : Shopify envoie un e-mail d'activation et renvoie ce code.
    case 'CUSTOMER_DISABLED':
      return MESSAGES_COMPTE.activationEnvoyee
    default:
      return null
  }
}

/**
 * Messages à afficher pour les customerUserErrors d'une inscription : un par
 * erreur, sans doublon, jamais le texte brut de Shopify ; repli générique.
 */
export function messagesErreursInscription(errors: ErreurClientShopify[]): string[] {
  const messages = [...new Set(errors.map((e) => messageInscription(e) ?? MESSAGES_COMPTE.inscriptionGenerique))]
  // Le générique n'apporte rien à côté d'un message précis.
  const precis = messages.filter((m) => m !== MESSAGES_COMPTE.inscriptionGenerique)
  if (precis.length > 0) return precis
  return [MESSAGES_COMPTE.inscriptionGenerique]
}

/**
 * Message d'une connexion refusée par Shopify (customerAccessTokenCreate).
 * Toujours le même, compte créé en boutique jamais activé compris (décision
 * de Gestion du 01/12/2026) : la page ne dit pas si une fiche existe pour cet
 * e-mail. La page Connexion porte une phrase générale pour ces clients.
 */
export function messageErreurConnexion(_errors: ErreurClientShopify[]): string {
  return MESSAGES_COMPTE.identifiantsIncorrects
}

/**
 * Résultat d'une demande « mot de passe oublié » (customerRecover).
 * Un e-mail inconnu donne la même réponse qu'un e-mail connu : la page ne
 * dit jamais si un compte existe. Avant le 01/12/2026, toute réponse de
 * Shopify, erreurs comprises, affichait « E-mail envoyé ».
 */
export function issueRecuperation(errors: ErreurClientShopify[]): { ok: true } | { ok: false; message: string } {
  // E-mail inconnu ou client créé en boutique sans compte en ligne : même
  // réponse qu'un envoi réussi (la page en dit assez pour ce second cas sans
  // révéler qu'une fiche existe).
  const restantes = errors.filter((e) => e.code !== 'UNIDENTIFIED_CUSTOMER' && e.code !== 'CUSTOMER_DISABLED')
  if (restantes.length === 0) return { ok: true }
  for (const e of restantes) {
    switch (e.code) {
      case 'BLANK':
        return { ok: false, message: MESSAGES_COMPTE.emailVide }
      case 'INVALID':
        return { ok: false, message: MESSAGES_COMPTE.emailInvalide }
      case 'BAD_DOMAIN':
        return { ok: false, message: MESSAGES_COMPTE.emailDomaine }
    }
  }
  // Limite de Shopify par adresse IP : message sans code connu.
  if (restantes.some((e) => /limit|exceed|throttl|too many/i.test(e.message ?? ''))) {
    return { ok: false, message: MESSAGES_COMPTE.tropDeDemandes }
  }
  return { ok: false, message: MESSAGES_COMPTE.recuperationImpossible }
}

/** Erreur liée au lien lui-même (expiré, déjà utilisé, client introuvable). */
export function estErreurDeLien(e: ErreurClientShopify): boolean {
  const c = champ(e)
  return (
    e.code === 'TOKEN_INVALID' ||
    e.code === 'UNIDENTIFIED_CUSTOMER' ||
    (e.code === 'INVALID' && (c === 'resetUrl' || c === 'activationUrl'))
  )
}

/** Un message par erreur d'un nouveau mot de passe, sans doublon ; repli générique. */
export function messagesErreursNouveauMotDePasse(errors: ErreurClientShopify[]): string[] {
  const traduire = (e: ErreurClientShopify): string => {
    if (estErreurDeLien(e)) return MESSAGES_COMPTE.lienExpire
    switch (e.code) {
      case 'ALREADY_ENABLED':
        return MESSAGES_COMPTE.compteDejaActive
      case 'CUSTOMER_DISABLED':
        return MESSAGES_COMPTE.compteDesactive
      case 'TOO_SHORT':
        return MESSAGES_COMPTE.motDePasseCourt
      case 'TOO_LONG':
        return MESSAGES_COMPTE.motDePasseLong
      case 'PASSWORD_STARTS_OR_ENDS_WITH_WHITESPACE':
        return MESSAGES_COMPTE.motDePasseEspace
      case 'BLANK':
        return MESSAGES_COMPTE.motDePasseVide
      case 'INVALID':
        return MESSAGES_COMPTE.motDePasseRefuse
      default:
        return MESSAGES_COMPTE.nouveauMotDePasseImpossible
    }
  }
  const messages = [...new Set(errors.map(traduire))]
  const precis = messages.filter((m) => m !== MESSAGES_COMPTE.nouveauMotDePasseImpossible)
  return precis.length ? precis : [MESSAGES_COMPTE.nouveauMotDePasseImpossible]
}

/**
 * Erreur GraphQL renvoyée par Shopify (pas une panne) : lib/shopify/client
 * préfixe ces erreurs par « Shopify GraphQL: », les pannes HTTP par
 * « Shopify GraphQL HTTP ». Une limite de débit reste une panne passagère.
 */
export function estRefusDuLien(texte: string): boolean {
  return /^Shopify GraphQL: /.test(texte) && !/sans données|throttl|limit|too many|trop de/i.test(texte)
}
