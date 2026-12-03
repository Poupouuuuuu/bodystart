import { describe, it, expect } from 'vitest'
import {
  MESSAGES_NEWSLETTER,
  issueContactExistant,
  lirePromesse,
  messageErreurInscription,
  messageSucces,
} from './newsletter-inscription'

describe('newsletter : aucune promesse non tenue', () => {
  it('nouveau contact : le code seulement si la promesse est active', () => {
    expect(messageSucces('nouveau', true)).toBe(MESSAGES_NEWSLETTER.codeEnvoye)
    expect(messageSucces('nouveau', false)).toBe(MESSAGES_NEWSLETTER.inscrit)
  })

  it('contact déjà connu : jamais de promesse de code, même si la promesse est active', () => {
    expect(messageSucces('reabonne', true)).toBe(MESSAGES_NEWSLETTER.reabonne)
    expect(messageSucces('deja_abonne', true)).toBe(MESSAGES_NEWSLETTER.dejaAbonne)
    expect(messageSucces(undefined, true)).toBe(MESSAGES_NEWSLETTER.inscrit)
  })

  it('état d’abonnement d’un contact existant', () => {
    expect(issueContactExistant('SUBSCRIBED')).toBe('deja_abonne')
    for (const etat of ['NOT_SUBSCRIBED', 'UNSUBSCRIBED', 'PENDING', null, undefined]) {
      expect(issueContactExistant(etat)).toBe('reabonne')
    }
  })

  it('un message par erreur', () => {
    expect(messageErreurInscription(400)).toBe(MESSAGES_NEWSLETTER.emailInvalide)
    expect(messageErreurInscription(422)).toBe(MESSAGES_NEWSLETTER.refusee)
    expect(messageErreurInscription(429)).toBe(MESSAGES_NEWSLETTER.tropDeTentatives)
    expect(messageErreurInscription(500)).toBe(MESSAGES_NEWSLETTER.panne)
    expect(messageErreurInscription(0)).toBe(MESSAGES_NEWSLETTER.panne)
  })

  it('métachamp : absent, faux ou mal écrit = pas de promesse', () => {
    expect(lirePromesse('true')).toBe(true)
    for (const v of [null, undefined, '', 'false', 'TRUE', '1']) expect(lirePromesse(v)).toBe(false)
  })
})
