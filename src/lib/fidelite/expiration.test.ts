import { describe, expect, it } from 'vitest'
import { debutDuRappel, dernierJourDuGain, finDeValidite, PREMIERE_REMISE_A_ZERO } from './expiration'

describe('expiration de la cagnotte (règle du 31/10)', () => {
  it('gagnée de janvier à novembre : utilisable jusqu’au 31/12 de la même année', () => {
    expect(dernierJourDuGain(new Date('2027-03-10T12:00:00+01:00'))).toBe('2027-12-31')
    expect(dernierJourDuGain(new Date('2028-11-30T12:00:00+01:00'))).toBe('2028-12-31')
  })

  it('gagnée en décembre : passe à l’année suivante', () => {
    expect(dernierJourDuGain(new Date('2027-12-05T12:00:00+01:00'))).toBe('2028-12-31')
  })

  it('compte le mois à Paris : le 30/11 à 23 h 30 UTC est déjà décembre', () => {
    expect(dernierJourDuGain(new Date('2027-11-30T23:30:00Z'))).toBe('2028-12-31')
    expect(dernierJourDuGain(new Date('2027-11-30T22:30:00Z'))).toBe('2027-12-31')
  })

  it('rien n’expire avant la première remise à zéro du 31/12/2027, même gagné avant le lancement', () => {
    expect(PREMIERE_REMISE_A_ZERO).toBe('2027-12-31')
    expect(dernierJourDuGain(new Date('2026-06-01T12:00:00+02:00'))).toBe('2027-12-31')
    expect(dernierJourDuGain(new Date('2026-12-15T12:00:00+01:00'))).toBe('2027-12-31')
  })

  it('fin de validité : 1er janvier suivant à 00 h, heure de Paris', () => {
    const fin = finDeValidite(new Date('2027-03-10T12:00:00+01:00'))
    expect(fin.toISOString()).toBe('2027-12-31T23:00:00.000Z')
    expect(new Date('2027-12-31T23:59:59+01:00').getTime()).toBeLessThan(fin.getTime())
    expect(new Date('2028-01-01T00:00:00+01:00').getTime()).toBe(fin.getTime())
  })

  it('rappel dans le Wallet à partir du 1er décembre de l’année d’expiration', () => {
    expect(debutDuRappel(new Date('2027-03-10T12:00:00+01:00'))).toBe('2027-12-01')
    expect(debutDuRappel(new Date('2027-12-05T12:00:00+01:00'))).toBe('2028-12-01')
  })
})
