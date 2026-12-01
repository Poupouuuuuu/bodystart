import { describe, it, expect } from 'vitest'
import { MESSAGES_CAGNOTTE, codeNonApplicable, messagePlafond, messageRefusCagnotte } from './cagnotte-panier'

describe('cagnotte au panier : refus expliqués, jamais de texte technique', () => {
  it('session, programme, limite', () => {
    expect(messageRefusCagnotte(401, { error: 'unauthorized' })).toBe(MESSAGES_CAGNOTTE.connexion)
    expect(messageRefusCagnotte(403, { error: 'not_enrolled' })).toBe(MESSAGES_CAGNOTTE.programmeInactif)
    expect(messageRefusCagnotte(429, { error: 'rate_limited' })).toBe(MESSAGES_CAGNOTTE.tropDeDemandes)
  })

  it('raisons de validation', () => {
    expect(messageRefusCagnotte(400, { error: 'validation_failed', reason: 'insufficient_balance' })).toBe(
      MESSAGES_CAGNOTTE.soldeInsuffisant
    )
    expect(messageRefusCagnotte(400, { error: 'validation_failed', reason: 'above_cap', maxAllowedCents: 2350 })).toBe(
      'Tu peux utiliser au plus 23,50 € sur ce panier (50 % du montant).'
    )
    expect(messageRefusCagnotte(400, { error: 'validation_failed', reason: 'invalid_cart' })).toBe(MESSAGES_CAGNOTTE.panierInvalide)
  })

  it('texte Zod ou erreur de base : message clair, sans le détail', () => {
    const zod = { error: 'invalid_body', detail: '[{"code":"too_small","minimum":1,"path":["cartSubtotalCents"]}]' }
    expect(messageRefusCagnotte(400, zod)).toBe(MESSAGES_CAGNOTTE.panierInvalide)
    const base = { error: 'reserve_failed', detail: '[reserveRedemption] DB insert failed: duplicate key' }
    expect(messageRefusCagnotte(500, base)).toBe(MESSAGES_CAGNOTTE.reservationImpossible)
    expect(messageRefusCagnotte(502, null)).toBe(MESSAGES_CAGNOTTE.reservationImpossible)
  })

  it('plafond nul : panier trop petit', () => {
    expect(messagePlafond(0)).toBe('Ce panier est trop petit pour utiliser ta cagnotte.')
  })

  it('code présent mais non applicable', () => {
    expect(codeNonApplicable([{ code: 'LY-ABC', applicable: false }], 'LY-ABC')).toBe(true)
    expect(codeNonApplicable([{ code: 'LY-ABC', applicable: true }], 'LY-ABC')).toBe(false)
    expect(codeNonApplicable([], 'LY-ABC')).toBe(false)
    expect(codeNonApplicable(undefined, 'LY-ABC')).toBe(false)
  })
})
