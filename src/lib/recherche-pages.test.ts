import { describe, expect, it } from 'vitest'
import { rechercherProches, type Recherchable } from './recherche'
import { pagesTrouvees } from './recherche-pages'

const fiche = (title: string, productType: string, parfums: string[]) =>
  ({
    title,
    productType,
    vendor: 'Marque',
    tags: [],
    availableForSale: true,
    variantes: parfums.map((p, i) => ({
      id: `gid://shopify/ProductVariant/${i}`,
      title: p,
      availableForSale: true,
      selectedOptions: [{ name: 'Parfum', value: p }],
    })),
  }) as unknown as Recherchable

const catalogue = [
  fiche('Iso Whey', 'Protéines', ['Fraise', 'Vanille']),
  fiche('Mutant Mass gainer', 'Protéines', ['Vanille', 'Chocolat']),
  fiche('Metabolic Mass gainer', 'Protéines', ['Chocolat']),
]
const titres = (q: string) => rechercherProches(catalogue, q)?.trouvailles.map((t) => (t.produit as unknown as { title: string }).title)

describe('recherche sans résultat', () => {
  it('« gainer fraise » : le produit compte plus que le parfum, dans les deux sens', () => {
    expect(rechercherProches(catalogue, 'gainer fraise')?.mots).toBe('gainer')
    expect(titres('gainer fraise')).toEqual(['Mutant Mass gainer', 'Metabolic Mass gainer'])
    expect(rechercherProches(catalogue, 'fraise gainer')?.mots).toBe('gainer')
  })
  it('un mot inconnu est mis de côté ; un seul mot, ou rien d’approchant : null', () => {
    expect(rechercherProches(catalogue, 'gainer banane')?.mots).toBe('gainer')
    expect(rechercherProches(catalogue, 'banane')).toBeNull()
    expect(rechercherProches(catalogue, 'kiwi banane')).toBeNull()
  })
})

describe('pages du site dans la recherche', () => {
  it('cagnotte, livraison, horaires', () => {
    const vers = (q: string) => pagesTrouvees(q).map((p) => p.href)
    expect(vers('cagnotte')).toEqual(['/cagnotte'])
    expect(vers('Fidélité')).toEqual(['/cagnotte'])
    expect(vers('frais de livraison')).toEqual(['/livraison'])
    expect(vers('horaires boutique')).toEqual(['/stores'])
  })
  it('jamais sur un nom de produit', () => {
    for (const q of ['whey', 'créatine', 'gainer vanille', 'collagène', 'pack', 'barre protéinée', 'bcaa', 'magnésium']) expect(pagesTrouvees(q), q).toEqual([])
  })
})
