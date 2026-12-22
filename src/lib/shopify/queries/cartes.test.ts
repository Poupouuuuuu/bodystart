import { describe, expect, it } from 'vitest'
import * as requetes from './products'
import { VARIANTES_CARTE, requeteProduitsParHandles } from './products'

// Une requête qui alimente une carte produit (métachamp format lu pour
// withCardPrice) doit demander les mêmes champs de variantes que les autres.
describe('requêtes des cartes produit', () => {
  const textes: [string, string][] = [
    ...Object.entries(requetes).flatMap(([nom, t]): [string, string][] => (typeof t === 'string' ? [[nom, t]] : [])),
    ['requeteProduitsParHandles', requeteProduitsParHandles(2)],
  ]

  it('chaque requête avec le résumé de carte lit parfums, formats et photos', () => {
    const cartes = textes.filter(([, t]) => t.includes('formatMeta:'))
    expect(cartes.length).toBeGreaterThanOrEqual(4)
    expect(cartes.filter(([, t]) => !t.includes(VARIANTES_CARTE)).map(([nom]) => nom)).toEqual([])
  })

  it('aucune autre écriture de prixVariantes', () => {
    for (const [nom, t] of textes) {
      expect(t.split(VARIANTES_CARTE).join('').includes('prixVariantes:'), nom).toBe(false)
    }
  })

  it('les champs utiles au choix sont là', () => {
    expect(VARIANTES_CARTE).toMatch(/selectedOptions \{\s+name\s+value/)
    expect(VARIANTES_CARTE).toMatch(/image \{\s+url/)
  })
})
