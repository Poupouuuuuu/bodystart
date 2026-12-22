import { describe, expect, it } from 'vitest'
import { getCategoryPage } from './categories'
import { AUTRES_EN_BOUTIQUE, RAYONS_AVEC_BLOC, rechercheEnBoutique } from './en-boutique'
import { BODY_START_STORES } from './shopify/types'

describe('bloc « en boutique » (boosters, brûleurs, pré-workouts)', () => {
  it('recherche : booster, brûleur et pré-workout, quelle que soit la graphie', () => {
    for (const q of [
      'booster',
      'Boosters testostérone',
      'bruleur',
      'Brûleurs de graisse',
      'pre-workout',
      'pré workout',
      'PREWORKOUT',
      'pre workouts',
    ])
      expect([q, rechercheEnBoutique(q)]).toEqual([q, true])
  })

  it('rien sur les autres recherches', () => {
    for (const q of ['', 'whey', 'créatine', 'vitamine d', 'eric favre']) expect([q, rechercheEnBoutique(q)]).toEqual([q, false])
  })

  it('rayons existants, sans l’encadré boutique (pas de doublon)', () => {
    for (const slug of RAYONS_AVEC_BLOC) {
      expect(getCategoryPage(slug), slug).toBeDefined()
      expect(getCategoryPage(slug)?.enBoutique, slug).toBeUndefined()
    }
  })

  it('adresse et horaires de la boutique, aucun tiret long', () => {
    const boutique = BODY_START_STORES.find((s) => s.isActive)!
    expect(AUTRES_EN_BOUTIQUE.texte).toContain(boutique.address)
    const ouverts = boutique.hours.filter((h) => h.open !== 'Fermé')
    expect(ouverts.map((h) => h.day)).toEqual(['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'])
    for (const h of ouverts) expect([h.open, h.close]).toEqual(['11:00', '19:00'])
    expect(Object.values(AUTRES_EN_BOUTIQUE).join(' ')).not.toMatch(/[–—]/)
  })
})
