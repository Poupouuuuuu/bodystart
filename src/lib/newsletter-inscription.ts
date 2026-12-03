// Inscription à la newsletter : ce qu'on dit au visiteur (E7, 02/12/2026).
//
// Avant : la popup affichait « Ton code arrive dans ta boîte mail » pour
// toute réponse positive. Or le code BIENVENUE5 n'est envoyé que par
// l'automatisation Shopify Email, à la création d'un contact (étiquette
// popup-10) : un e-mail déjà connu (client de la caisse, joueur de la roue,
// abonné) ne le reçoit jamais. Et toute erreur donnait « Oups, réessaie ».
//
// Décisions de Gestion (01/12/2026) :
// - aucune étiquette popup-10 sur un contact existant (le code est réservé
//   à la première inscription, l'élargir relève de l'utilisateur) ;
// - un message vrai pour chaque cas ;
// - aucune promesse de code tant que le métachamp boutique
//   bodystart.newsletter_promesse n'est pas à true (l'automatisation de
//   bienvenue doit être active, vérifiée par l'utilisateur).
//
// Pur. Testé dans newsletter-inscription.test.ts.

export type IssueInscription = 'nouveau' | 'reabonne' | 'deja_abonne'

const TELEPHONE = '07 61 84 75 80'

export const MESSAGES_NEWSLETTER = {
  codeEnvoye: 'Ton code arrive dans ta boîte mail (pense à regarder les spams).',
  inscrit: 'Merci, tu es inscrit à notre newsletter.',
  reabonne:
    "C'est noté, tu es inscrit à notre newsletter. Le code de bienvenue est réservé à la première inscription.",
  dejaAbonne:
    "Tu es déjà inscrit à notre newsletter. Le code de bienvenue part une seule fois, à la première inscription. Tu ne l'as pas reçu ? Écris-nous ou passe en boutique.",
  emailInvalide: "Cette adresse e-mail n'est pas valide.",
  tropDeTentatives: 'Trop de tentatives. Réessaie dans quelques minutes.',
  refusee: `Cette adresse n'a pas pu être inscrite. Écris-nous ou appelle-nous au ${TELEPHONE}.`,
  panne: "L'inscription n'a pas marché. Réessaie dans un instant.",
} as const

/** Texte du succès : la promesse du code seulement pour un nouveau contact, et si elle est tenue. */
export function messageSucces(issue: IssueInscription | undefined, promesse: boolean): string {
  switch (issue) {
    case 'deja_abonne':
      return MESSAGES_NEWSLETTER.dejaAbonne
    case 'reabonne':
      return MESSAGES_NEWSLETTER.reabonne
    case 'nouveau':
      return promesse ? MESSAGES_NEWSLETTER.codeEnvoye : MESSAGES_NEWSLETTER.inscrit
    default:
      // Réponse d'une ancienne version de la route : rien de promis.
      return MESSAGES_NEWSLETTER.inscrit
  }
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

/** Valeur du métachamp bodystart.newsletter_promesse : seul « true » promet un code. */
export function lirePromesse(valeur: string | null | undefined): boolean {
  return valeur === 'true'
}
