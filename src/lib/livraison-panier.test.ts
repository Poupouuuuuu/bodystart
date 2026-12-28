import { describe, expect, it } from 'vitest'
import { aideRelais, barreUtile, coutLivraison, paliersLivraison, phraseLivraison, type Barre } from './livraison-panier'
import { LIVRAISON_OFFERTE, TARIFS_LIVRAISON } from './shipping'

const lu = (t: string) => t.replace(/\u00a0/g, ' ')
const phrase = (base: number) => {
  const { avant, reste, apres } = phraseLivraison(base)
  return avant + (reste ?? '') + apres
}

describe('tarifs du 25/12/2026', () => {
  it('un seul endroit, les mêmes mots partout', () => {
    expect(lu(TARIFS_LIVRAISON)).toBe('Point relais 5,90 €, offert dès 70 €. Domicile 8,90 €, offert dès 110 €.')
    expect(lu(LIVRAISON_OFFERTE)).toBe('offerte dès 70 € en point relais et 110 € à domicile')
  })
})

describe('barre à deux paliers', () => {
  it('ce qu’elle dit, aux seuils exacts et juste avant', () => {
    expect(phrase(44.9)).toBe('Plus que 25.1 pour le point relais offert.')
    expect(phrase(69.99)).toBe('Plus que 0.01 pour le point relais offert.')
    expect(phrase(70)).toBe('Point relais offert. Plus que 40 pour le domicile.')
    expect(phrase(109.99)).toBe('Point relais offert. Plus que 0.01 pour le domicile.')
    expect(phrase(110)).toBe('Livraison offerte.')
  })
  it('ligne « Livraison » au-dessus du total', () => {
    expect([44.9, 70, 109.99, 110].map((b) => lu(coutLivraison(b)))).toEqual(['dès 5,90 €, ou retrait gratuit', 'offerte en point relais', 'offerte en point relais', 'offerte'])
  })
  it('aide sous « Commander » : le nom exact de l’onglet de Shopify', () => {
    expect([69.99, 70].map((b) => lu(aideRelais(b)))).toEqual([
      'Point relais à 5,90 € : à l’étape suivante, onglet « Point de retrait ».',
      'Point relais offert : à l’étape suivante, onglet « Point de retrait ».',
    ])
  })
  it('paliers cochés une fois atteints', () => {
    expect([44.9, 81.8, 119.8].map((b) => paliersLivraison(b).map((p) => p.atteint))).toEqual([[false, false], [true, false], [true, true]])
  })
})

describe('« Ajoute une barre : point relais offert »', () => {
  const barre: Barre = { variantId: 'v', nom: 'Crunch Bar', parfum: 'Salted Caramel', image: null, price: '2.9', currency: 'EUR' }
  it('seulement si elle suffit', () => {
    expect(barreUtile(barre, 69.8, 0)).toBe(barre)
    expect(barreUtile(barre, 67.1, 0)).toBe(barre)
    expect(barreUtile(barre, 67.09, 0)).toBeNull()
    expect(barreUtile(barre, 70, 0)).toBeNull()
  })
  it('jamais avec une remise, sans stock, ou plus chère que le port', () => {
    expect(barreUtile(barre, 69.8, 3)).toBeNull()
    expect(barreUtile(null, 69.8, 0)).toBeNull()
    expect(barreUtile({ ...barre, price: '5.9' }, 69.8, 0)).toBeNull()
  })
})
