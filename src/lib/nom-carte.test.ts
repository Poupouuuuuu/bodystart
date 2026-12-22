import { describe, expect, it } from 'vitest'
import { formatDuNom, nomCarte } from './nom-carte'

const lire = (t: string) => formatDuNom(t)?.replace(/\u00a0/g, ' ') ?? null

describe('nom court des cartes', () => {
  it('garde ce qui précède « - »', () => {
    expect(nomCarte('Clear Fusion - Protéine')).toBe('Clear Fusion')
    expect(nomCarte('Metabolic Mass - Gainer 6 kg')).toBe('Metabolic Mass')
    expect(nomCarte('Cream of Rice PER4M - Crème de Riz 2 kg')).toBe('Cream of Rice PER4M')
    expect(nomCarte('Whey Native Protimuscle')).toBe('Whey Native Protimuscle')
  })
  it('ne coupe pas un mot à trait d’union', () => {
    expect(nomCarte('L-Carnitine 1500 - 120 gélules')).toBe('L-Carnitine 1500')
    expect(nomCarte('V-Type BCAA')).toBe('V-Type BCAA')
    expect(nomCarte('T-Shirt Applied Nutrition - Bleu Marine')).toBe('T-Shirt Applied Nutrition')
  })
  it('retrouve le format retiré du nom', () => {
    expect(lire('Metabolic Mass - Gainer 6 kg')).toBe('6 kg')
    expect(lire('Whey Protein PER4M - 2,01 kg')).toBe('2,01 kg')
    expect(lire('Magnésium Bisglycinate DY - 90 capsules')).toBe('90 capsules')
    expect(lire('Liquid L-Carnitine XL - 1 Litre')).toBe('1 Litre')
    expect(lire('Clear Fusion - Protéine')).toBeNull()
    expect(lire('Whey 2 kg')).toBeNull()
  })
})
