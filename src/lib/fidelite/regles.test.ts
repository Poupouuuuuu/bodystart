import { describe, expect, it } from 'vitest'
import { anneesDiamant, bonDuCode, BONS, bonsPour, cadeauxDiamant, niveau, tauxDeLAchat, type Achat } from './regles'

const a = (le: string, euros: number): Achat => ({ le: new Date(le), montantCents: euros * 100 })
const le = (s: string) => new Date(s)

describe('niveaux', () => {
  it('3 %, puis 4 % dès 300 €, puis 5 % dès 600 €, sur l’année civile', () => {
    const pour = (euros: number) => niveau([a('2027-02-01T12:00:00Z', euros)], le('2027-06-01T12:00:00Z'))
    expect([0, 299.99, 300, 599.99, 600, 5000].map((e) => pour(e).tauxBp)).toEqual([300, 300, 400, 400, 500, 500])
    expect([0, 300, 600, 1199.99, 1200].map((e) => pour(e).nom)).toEqual(['Argent', 'Or', 'Platine', 'Platine', 'Diamant'])
    expect(pour(250).prochain).toEqual({ nom: 'Or', tauxBp: 400, manqueCents: 5000 })
    expect(pour(600).prochain).toEqual({ nom: 'Diamant', tauxBp: 500, manqueCents: 60000 })
    expect(pour(1200).prochain).toBeNull()
  })

  it('l’achat qui franchit un seuil compte à l’ancien taux, le suivant au nouveau', () => {
    const achats = [a('2027-02-01T12:00:00Z', 290), a('2027-03-01T12:00:00Z', 50)]
    expect(tauxDeLAchat(le('2027-03-01T12:00:00Z'), achats)).toBe(300)
    expect(tauxDeLAchat(le('2027-03-02T12:00:00Z'), achats)).toBe(400)
  })

  it('le 1er janvier, le niveau vient de l’année écoulée, puis se perd un an plus tard', () => {
    const achats = [a('2027-05-01T12:00:00Z', 650)]
    expect(niveau(achats, le('2028-01-01T08:00:00Z'))).toEqual({ nom: 'Platine', tauxBp: 500, anneeCents: 0, prochain: { nom: 'Diamant', tauxBp: 500, manqueCents: 120000 } })
    expect(niveau(achats, le('2029-01-01T08:00:00Z')).tauxBp).toBe(300)
  })

  it('l’année change à minuit à Paris, pas à Londres', () => {
    const achats = [a('2027-12-31T23:30:00Z', 300)] // 0 h 30 le 1er janvier 2028 à Paris
    expect(niveau(achats, le('2028-02-01T12:00:00Z')).anneeCents).toBe(30000)
  })

  it('un remboursement fait redescendre, un achat à venir ne compte pas, le minimum posé à la main reste', () => {
    expect(niveau([a('2027-02-01T12:00:00Z', 0), a('2027-09-01T12:00:00Z', 900)], le('2027-06-01T12:00:00Z')).tauxBp).toBe(300)
    expect(niveau([], le('2027-06-01T12:00:00Z'), 400)).toMatchObject({ nom: 'Or', tauxBp: 400 })
    expect(niveau([], le('2027-06-01T12:00:00Z'), 500).nom).toBe('Platine')
  })
})

describe('bons', () => {
  it('un client à 23 € a les trois, à 4,99 € aucun', () => {
    expect([499, 500, 1999, 2300].map((s) => bonsPour(s).map((b) => b.code))).toEqual([[], ['BON5'], ['BON5', 'BON10'], ['BON5', 'BON10', 'BON20']])
  })

  it('jamais plus de la moitié du panier', () => {
    for (const b of BONS) expect(b.cents * 2).toBe(b.desCents)
  })

  it('reconnaît un code quelle que soit la casse, rien d’autre', () => {
    expect(bonDuCode(' bon10 ')?.cents).toBe(1000)
    expect([bonDuCode('BON50'), bonDuCode('BS-BON5'), bonDuCode(null)]).toEqual([undefined, undefined, undefined])
  })
})

describe('cadeau du niveau Diamant', () => {
  const codes = (achats: Achat[], quand: string) => cadeauxDiamant(achats, le(quand)).map((c) => c.code)

  it('à 1 200 € dans l’année, jusqu’au 31 mars suivant', () => {
    const achats = [a('2027-12-30T12:00:00Z', 1200)]
    expect(codes([a('2027-12-30T12:00:00Z', 1199.99)], '2027-12-31T12:00:00Z')).toEqual([])
    expect(codes(achats, '2027-12-31T12:00:00Z')).toEqual(['DIAMANT27'])
    expect(codes(achats, '2028-03-31T12:00:00Z')).toEqual(['DIAMANT27'])
    expect(codes(achats, '2028-04-01T12:00:00Z')).toEqual([])
  })

  it('un niveau gardé au 1er janvier ne redonne pas le cadeau', () => {
    const achats = [a('2027-05-01T12:00:00Z', 1500), a('2028-01-10T12:00:00Z', 100)]
    expect(niveau(achats, le('2028-02-01T12:00:00Z')).nom).toBe('Diamant')
    expect(codes(achats, '2028-02-01T12:00:00Z')).toEqual(['DIAMANT27'])
    expect(codes([...achats, a('2028-02-02T12:00:00Z', 1100)], '2028-02-03T12:00:00Z')).toEqual(['DIAMANT27', 'DIAMANT28'])
  })

  it('pas de cadeau pour les derniers jours de 2026', () => {
    expect(codes([a('2026-12-28T12:00:00Z', 1500)], '2026-12-30T12:00:00Z')).toEqual([])
    expect(codes([a('2026-12-28T12:00:00Z', 1500)], '2027-01-10T12:00:00Z')).toEqual([])
  })

  it('une étiquette par année', () => {
    expect(anneesDiamant(le('2028-02-01T12:00:00Z')).map((c) => [c.etiquette, c.jusquAu])).toEqual([
      ['cagnotte-diamant-27', '2028-03-31'],
      ['cagnotte-diamant-28', '2029-03-31'],
    ])
  })
})
