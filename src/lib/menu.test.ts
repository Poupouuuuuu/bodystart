import { describe, expect, it } from 'vitest'
import { ACCESSOIRES, LIEN_CARTE_CADEAU, RAYONS_MENU, RAYONS_VISIBLES } from './menu'
import { CATEGORY_PAGES, getCategoryPage, typesDuRayon } from './categories'
import { rayonDeFiche } from './rayon-fiche'
import { getSousRayon } from './sous-rayons'
import { PRIORITES, sousCategoriesDe, SOUS_CATEGORIES } from './sous-categories'

const adresses = new Set(RAYONS_MENU.map((r) => r.href))

describe('menu des rayons (validé le 22/12/2026)', () => {
  it('liste et ordre validés', () => {
    expect(RAYONS_MENU.map((r) => r.label)).toEqual([
      'Protéines',
      'Gainers',
      'Créatine',
      'Acides aminés',
      'Santé et bien-être',
      'Barres et boissons',
      'Crème de riz et glucides',
      'Brûleurs',
      'Pré-workout',
      'Packs',
      'Tous les produits',
    ])
    expect(RAYONS_VISIBLES.map((r) => r.label)).toEqual(['Protéines', 'Créatine', 'Santé', 'Packs'])
  })

  it('aucun lien mort : chaque /categories du menu existe, et chaque page de rayon est au menu', () => {
    for (const { href } of [...RAYONS_MENU, ...RAYONS_VISIBLES, ACCESSOIRES]) {
      const slug = href.match(/^\/categories\/(.+)$/)?.[1]
      if (slug) expect(getCategoryPage(slug) ?? getSousRayon(slug), href).toBeDefined()
    }
    const toutes = new Set([...adresses, ACCESSOIRES.href])
    for (const c of CATEGORY_PAGES) expect(toutes.has(`/categories/${c.slug}`), c.slug).toBe(true)
  })

  it('chaque type de produit vendu sur le site a un rayon au menu', () => {
    // Types des produits publiés, relevé de l'Admin API croisé avec le plan du site le 22/12/2026.
    const types = [
      'Protéines', 'Créatine', 'Acides aminés', 'Santé', 'Boosters', 'Barres protéinées', 'Snacks', 'Boissons',
      'Glucides', 'Brûleur', 'Pré-workout', 'Pack', 'Coffret',
    ]
    for (const productType of types) {
      const { href } = rayonDeFiche({ productType })
      expect(adresses.has(href) && href !== '/products', productType).toBe(true)
    }
    expect(rayonDeFiche({ productType: 'Accessoires' }).href).toBe(ACCESSOIRES.href)
  })

  it('un type Shopify n’est que dans un seul rayon', () => {
    const types = CATEGORY_PAGES.flatMap(typesDuRayon)
    expect(new Set(types).size).toBe(types.length)
  })

  it('le rayon Boosters a rejoint Santé, avec son avertissement', () => {
    expect(getCategoryPage('boosters')).toBeUndefined()
    const sante = getCategoryPage('sante')!
    expect(typesDuRayon(sante)).toEqual(['Santé', 'Boosters'])
    expect(sante.h1).toBe('Santé & bien-être : vitamines, minéraux et essentiels')
    expect(sante.intro.join(' ')).toContain('déconseillées aux femmes enceintes ou allaitantes')
  })

  it('barres et boissons : une pastille par produit, d’après les étiquettes réelles', () => {
    const cle = 'barres-proteinees' as const
    const pastille = (tags: string[]) => sousCategoriesDe(tags, SOUS_CATEGORIES[cle], PRIORITES[cle])
    expect(getCategoryPage(cle)!.h1).toBe('Barres protéinées : environ 20 g de protéines par barre')
    expect(pastille(['barre', 'snack'])).toEqual(['barres'])
    expect(pastille(['avoine', 'barre', 'flapjack', 'proteine', 'snack'])).toEqual(['barres'])
    expect(pastille(['boisson', 'pret-a-boire', 'proteine'])).toEqual(['boissons'])
    expect(pastille(['energy', 'preworkout', 'shot'])).toEqual(['boissons'])
    expect(pastille(['muesli', 'petit-dejeuner', 'proteine', 'snack'])).toEqual(['snacks'])
  })

  it('la carte cadeau n’est pas dans la liste fixe : son lien dépend de sa publication', () => {
    expect([...RAYONS_MENU, ...RAYONS_VISIBLES, ACCESSOIRES].some((l) => l.href === LIEN_CARTE_CADEAU.href)).toBe(false)
  })
})
