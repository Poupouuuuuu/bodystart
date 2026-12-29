import { describe, expect, it } from 'vitest'
import { arriveeEstimee, estFerie, jourDeDepart, texteArrivee } from './arrivee'
import { BODY_START_STORES } from './shopify/types'
import { COLISSIMO, POINT_RELAIS } from './shipping'

const H = BODY_START_STORES[0].hours
const relais = (iso: string) => arriveeEstimee(H, POINT_RELAIS.transitDays!, new Date(iso))!
const domicile = (iso: string) => arriveeEstimee(H, COLISSIMO.transitDays!, new Date(iso))!

describe('arrivée estimée', () => {
  it('départ : le jour même avant midi, sinon la prochaine ouverture, fermetures comprises', () => {
    expect(jourDeDepart(H, new Date('2027-01-12T10:59:00Z'))).toBe('2027-01-12') // mardi 11 h 59
    expect(jourDeDepart(H, new Date('2027-01-12T11:00:00Z'))).toBe('2027-01-13')
    expect(jourDeDepart(H, new Date('2027-01-16T15:00:00Z'))).toBe('2027-01-18') // samedi après-midi : lundi
    expect(jourDeDepart(H, new Date('2026-12-24T18:00:00Z'))).toBe('2026-12-28') // comme le bandeau
    expect(jourDeDepart(H, new Date('2026-12-30T15:00:00Z'))).toBe('2027-01-04') // fermé du 31 au 3
  })
  it('jours ouvrés : ni week-end, ni jour férié', () => {
    expect(relais('2026-12-24T18:00:00Z')).toEqual({ du: '2026-12-30', au: '2026-12-31' })
    expect(domicile('2026-12-24T18:00:00Z')).toEqual({ du: '2026-12-30', au: '2027-01-04' })
    expect(texteArrivee(domicile('2026-12-24T18:00:00Z'))).toBe('entre le mercredi 30/12 et le lundi 04/01')
    expect(texteArrivee(relais('2026-12-24T18:00:00Z'), true)).toBe('entre le 30/12 et le 31/12')
  })
  it('fermeture du 31/12 au 03/01 : départ le lundi 4, comme une commande du lundi matin', () => {
    for (const t of ['2026-12-30T12:00:00Z', '2026-12-31T09:00:00Z', '2027-01-02T09:00:00Z', '2027-01-03T20:00:00Z', '2027-01-04T09:00:00Z']) {
      expect([relais(t), domicile(t)], t).toEqual([{ du: '2027-01-06', au: '2027-01-07' }, { du: '2027-01-06', au: '2027-01-08' }])
    }
  })
  it('jours fériés, fixes et mobiles', () => {
    // Pâques 2027 : 28 mars. Pâques 2028 : 16 avril.
    for (const d of ['2027-01-01', '2027-03-29', '2027-05-06', '2027-05-17', '2028-04-17', '2027-07-14', '2026-12-25']) expect(estFerie(d), d).toBe(true)
    for (const d of ['2027-03-28', '2026-12-26', '2027-01-02']) expect(estFerie(d), d).toBe(false)
  })
})
