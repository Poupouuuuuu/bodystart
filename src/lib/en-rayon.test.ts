import { describe, expect, it } from 'vitest'
import { enRayon, type ProduitEnRayon } from './en-rayon'

const p = (vendor: string, productType: string, plus: Partial<ProduitEnRayon> = {}): ProduitEnRayon => ({ vendor, productType, tags: [], availableForSale: true, ...plus })

describe('« En rayon aujourd’hui »', () => {
  it('rayons dans l’ordre du menu, marques les plus présentes d’abord, liens quand la page existe', () => {
    const lu = enRayon([
      p('PER4M', 'Créatine'),
      p('Nutrimuscle', 'Protéines'),
      p('Nutrimuscle', 'Glucides'),
      p('DY Nutrition', 'Protéines', { tags: ['gainer'] }),
      p('Corgenic', 'Snacks'),
    ])!
    expect(lu.rayons.map((r) => r.href)).toEqual(['/categories/proteines', '/categories/gainers', '/categories/creatine', '/categories/barres-proteinees', '/categories/glucides'])
    expect(lu.rayons[0].label).toBe('protéines')
    expect(lu.marques).toEqual([
      { label: 'Nutrimuscle', href: '/marques/nutrimuscle' },
      { label: 'Corgenic', href: null },
      { label: 'DY Nutrition', href: '/marques/dy-nutrition' },
      { label: 'PER4M', href: '/marques/per4m' },
    ])
  })
  it('jamais OstroVit, une rupture, une fin de série, un pack, une carte cadeau, un accessoire ni la marque maison', () => {
    const lu = enRayon([
      p('OstroVit', 'Santé'),
      p('Mutant', 'Protéines', { availableForSale: false }),
      p('Dedicated', 'Acides aminés', { carte: { epuise: true } }),
      p('BodyStart Nutrition', 'Pack'),
      p('Shaker & Co', 'Accessoires'),
      p('Zoomad', 'Acides aminés', { tags: ['Arrete'] }),
      p('Applied Nutrition', 'Boissons'),
    ])!
    expect(lu).toEqual({ rayons: [{ label: 'barres et boissons', href: '/categories/barres-proteinees' }], marques: [{ label: 'Applied Nutrition', href: null }] })
  })
  it('rien en stock ou Shopify muet : pas de phrase', () => {
    expect(enRayon([])).toBeNull()
  })
})
