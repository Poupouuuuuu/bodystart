import { describe, expect, it } from 'vitest'
import { MESSAGES_NEWSLETTER, issueContactExistant, messageErreurInscription, messageSucces } from './newsletter-inscription'

describe('inscription aux e-mails', () => {
  it('un message vrai par cas, jamais de code promis', () => {
    expect(messageSucces('nouveau')).toBe(MESSAGES_NEWSLETTER.inscrit)
    expect(messageSucces('reabonne')).toBe(MESSAGES_NEWSLETTER.inscrit)
    expect(messageSucces('deja_abonne')).toBe(MESSAGES_NEWSLETTER.dejaAbonne)
    expect(messageSucces(undefined)).toBe(MESSAGES_NEWSLETTER.inscrit)
    expect(Object.values(MESSAGES_NEWSLETTER).join(' ')).not.toMatch(/code|%|réduction/i)
  })
  it('état d’abonnement d’un contact existant', () => {
    expect(issueContactExistant('SUBSCRIBED')).toBe('deja_abonne')
    for (const e of ['NOT_SUBSCRIBED', 'UNSUBSCRIBED', null, undefined]) expect(issueContactExistant(e)).toBe('reabonne')
  })
  it('un message par erreur', () => {
    expect(messageErreurInscription(400)).toBe(MESSAGES_NEWSLETTER.emailInvalide)
    expect(messageErreurInscription(422)).toBe(MESSAGES_NEWSLETTER.refusee)
    expect(messageErreurInscription(429)).toBe(MESSAGES_NEWSLETTER.tropDeTentatives)
    expect(messageErreurInscription(500)).toBe(MESSAGES_NEWSLETTER.panne)
  })
})
