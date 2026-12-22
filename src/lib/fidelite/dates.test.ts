import { describe, expect, it } from 'vitest'
import { ajouterMois, anneeDeParis, jourDeParis, moisEcoules, veille } from './dates'

describe('jourDeParis', () => {
  it('compte le jour à Paris, pas en UTC (hiver UTC+1, été UTC+2)', () => {
    expect(jourDeParis(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01')
    expect(jourDeParis(new Date('2026-12-31T22:59:00Z'))).toBe('2026-12-31')
    expect(jourDeParis(new Date('2027-06-30T22:30:00Z'))).toBe('2027-07-01')
    expect(anneeDeParis(new Date('2026-12-31T23:30:00Z'))).toBe(2027)
  })
})

describe('ajouterMois', () => {
  it('garde le quantième, ramené au dernier jour du mois au besoin', () => {
    expect(ajouterMois('2027-01-31', 1)).toBe('2027-02-28')
    expect(ajouterMois('2028-01-31', 1)).toBe('2028-02-29')
    expect(ajouterMois('2027-12-31', 2)).toBe('2028-02-29')
    expect(ajouterMois('2027-03-15', 12)).toBe('2028-03-15')
  })

  it('recule aussi', () => {
    expect(ajouterMois('2027-03-15', -12)).toBe('2026-03-15')
    expect(ajouterMois('2027-01-10', -1)).toBe('2026-12-10')
    expect(ajouterMois('2028-02-29', -12)).toBe('2027-02-28')
  })
})

describe('moisEcoules', () => {
  it('compte les mois entiers', () => {
    expect(moisEcoules('2027-01-15', '2028-01-14')).toBe(11)
    expect(moisEcoules('2027-01-15', '2028-01-15')).toBe(12)
    expect(moisEcoules('2027-01-31', '2027-02-28')).toBe(1)
    expect(moisEcoules('2027-01-15', '2027-01-15')).toBe(0)
  })

  it('vaut 0 si la fin précède le début', () => {
    expect(moisEcoules('2027-05-01', '2027-04-01')).toBe(0)
  })
})

describe('veille', () => {
  it('jour précédent, changements de mois et d’année, 29 février', () => {
    expect(veille('2028-01-15')).toBe('2028-01-14')
    expect(veille('2028-03-01')).toBe('2028-02-29')
    expect(veille('2027-03-01')).toBe('2027-02-28')
    expect(veille('2028-01-01')).toBe('2027-12-31')
  })
})
