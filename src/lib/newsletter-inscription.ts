// Inscription à la newsletter : ce qu'on dit au visiteur (E7, 02/12/2026).
// Aucun code n'est promis ni envoyé à l'inscription depuis le 24/12/2026 (fin de
// la fenêtre « -5 % » et du code BIENVENUE5).
//
// Pur. Testé dans newsletter-inscription.test.ts.

export type IssueInscription = 'nouveau' | 'reabonne' | 'deja_abonne'

const TELEPHONE = '07 61 84 75 80'

export const MESSAGES_NEWSLETTER = {
  inscrit: 'C\'est noté, tu recevras nos e-mails.',
  dejaAbonne: 'Tu reçois déjà nos e-mails.',
  emailInvalide: "Cette adresse e-mail n'est pas valide.",
  tropDeTentatives: 'Trop de tentatives. Réessaie dans quelques minutes.',
  refusee: `Cette adresse n'a pas pu être inscrite. Écris-nous ou appelle-nous au ${TELEPHONE}.`,
  panne: "L'inscription n'a pas marché. Réessaie dans un instant.",
} as const

/** Texte du succès. */
export function messageSucces(issue: IssueInscription | undefined): string {
  return issue === 'deja_abonne' ? MESSAGES_NEWSLETTER.dejaAbonne : MESSAGES_NEWSLETTER.inscrit
}

/** Message d'un refus de /api/subscribe, d'après le code HTTP. */
export function messageErreurInscription(status: number): string {
  if (status === 400) return MESSAGES_NEWSLETTER.emailInvalide
  if (status === 422) return MESSAGES_NEWSLETTER.refusee
  if (status === 429) return MESSAGES_NEWSLETTER.tropDeTentatives
  return MESSAGES_NEWSLETTER.panne
}

/**
 * Issue d'une inscription pour un contact déjà connu de Shopify, d'après son
 * état d'abonnement : déjà abonné (rien ne change), ou abonné maintenant.
 */
export function issueContactExistant(marketingState: string | null | undefined): IssueInscription {
  return marketingState === 'SUBSCRIBED' ? 'deja_abonne' : 'reabonne'
}
