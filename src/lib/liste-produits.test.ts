import { describe, expect, it } from 'vitest'
import { CATEGORY_PAGES, typesDuRayon } from './categories'
import type { VarianteCompacte } from './choix-carte'
import {
  filtresDepart,
  construireListe,
  dansParfum,
  ecrireFiltres,
  lireFiltres,
  RAYONS_LISTE,
  SANS_FILTRE,
  type Filtres,
} from './liste-produits'
import type { ShopifyProduct } from './shopify/types'

const eur = (amount: string) => ({ amount, currencyCode: 'EUR' })

/** `variantes` : [parfum, format, prix en euros, en stock]. */
function produit(
  handle: string,
  opts: {
    type?: string
    tags?: string[]
    prix?: string
    dispo?: boolean
    cree?: string
    parfums?: string[]
    parfumSeul?: string
    variantes?: [number, number, number, 0 | 1][]
  } = {}
): ShopifyProduct {
  const { type = 'Protéines', tags = [], prix = '30', dispo = true, cree, parfums, parfumSeul, variantes } = opts
  return {
    id: handle,
    handle,
    title: handle,
    tags,
    vendor: 'Marque',
    productType: type,
    availableForSale: dispo,
    createdAt: cree,
    featuredImage: null,
    variants: { nodes: [] },
    priceRange: { minVariantPrice: eur(prix), maxVariantPrice: eur(prix) },
    carte: {
      ...(parfumSeul ? { parfum: parfumSeul } : {}),
      ...(variantes
        ? {
            choix: {
              parfums,
              formats: ['1 kg', '2 kg'],
              variantes: variantes.map(([p, f, e, s], i): VarianteCompacte => [`${handle}-${i}`, p, f, e * 100, s, -1]),
            },
          }
        : {}),
    },
  } as unknown as ShopifyProduct
}

const avec = (f: Partial<Filtres>): Filtres => ({ ...SANS_FILTRE, ...f })
const handles = (l: { lignes: { produit: ShopifyProduct }[] }) => l.lignes.map((x) => x.produit.handle)

const CATALOGUE = [
  produit('whey', {
    tags: ['whey'],
    parfums: ['Vanille', 'Chocolat'],
    variantes: [[0, 0, 40, 1], [0, 1, 75, 1], [1, 0, 42, 0], [1, 1, 70, 1]],
  }),
  produit('barre', { type: 'Barres protéinées', tags: ['barre', 'snack'], prix: '3' }),
  produit('gainer', { tags: ['gainer'], parfumSeul: 'Chocolate Fudge', prix: '60' }),
  produit('isolate-epuisee', { tags: ['isolate', 'whey'], dispo: false, prix: '20', parfumSeul: 'Vanilla' }),
  produit('canette', { type: 'Boissons', tags: ['boisson'], prix: '2.5', parfumSeul: 'Orange' }),
  produit('ashwagandha', { type: 'Boosters', tags: ['testo'], prix: '15' }),
  produit('shaker', { type: 'Accessoires', prix: '7' }),
]

describe('RAYONS_LISTE', () => {
  it('mêmes clés et mêmes types que les pages de rayon, plus les accessoires', () => {
    expect(RAYONS_LISTE.filter((r) => r.cle !== 'accessoires').map((r) => [r.cle, r.types]).sort()).toEqual(
      CATEGORY_PAGES.map((c) => [c.slug, typesDuRayon(c)]).sort()
    )
  })
})

describe('adresse', () => {
  const lire = (q: string, rayon?: string) => lireFiltres(new URLSearchParams(q), rayon)

  it('lit rayon, famille, parfum, objectif et tri ; ignore l’inconnu', () => {
    expect(lire('cat=proteines&tag=gainer&parfum=chocolat&tri=prix')).toEqual(
      avec({ rayon: 'proteines', famille: 'gainer', parfum: 'chocolat', tri: 'prix' })
    )
    expect(lire('obj=muscle')).toEqual(avec({ objectif: 'muscle' }))
    expect(lire('cat=chaussures&tag=whey&parfum=bleu&tri=hasard&obj=x')).toEqual(SANS_FILTRE)
    expect(lire('cat=creatine&tag=gainer')).toEqual(avec({ rayon: 'creatine' }))
  })
  it('garde valables les liens des anciens rayons réunis', () => {
    expect(lire('cat=boissons')).toEqual(avec({ rayon: 'barres-proteinees', famille: 'boissons' }))
    expect(lire('cat=snacks')).toEqual(avec({ rayon: 'barres-proteinees', famille: 'snacks' }))
  })
  it('page d’un rayon : le rayon ne se lit pas et ne s’écrit pas dans l’adresse', () => {
    const f = lire('cat=creatine&tag=whey&obj=muscle', 'proteines')
    expect(f).toEqual(avec({ rayon: 'proteines', famille: 'whey', tri: 'ventes' }))
    expect(lire('tri=recommandes', 'proteines').tri).toBe('ventes')
    expect(ecrireFiltres('', filtresDepart('proteines'), 'proteines')).toBe('')
    expect(ecrireFiltres('?utm_source=mail', { ...f, tri: 'prix-desc' }, 'proteines')).toBe('?utm_source=mail&tag=whey&tri=prix-desc')
  })
  it('écrit puis relit la même sélection, garde les autres paramètres, vide sans filtre', () => {
    const f = avec({ rayon: 'proteines', famille: 'whey', parfum: 'vanille', tri: 'nouveautes' })
    const q = ecrireFiltres('?saison=aucun&tag=gainer', f)
    expect(q).toContain('saison=aucun')
    expect(lire(q)).toEqual(f)
    expect(ecrireFiltres('?cat=proteines&tri=prix', SANS_FILTRE)).toBe('')
    expect(ecrireFiltres('', avec({ tri: 'ventes' }))).toBe('?tri=ventes')
  })
})

describe('construireListe', () => {
  it('« Recommandés » par défaut, « Les plus vendus » dans l’ordre reçu ; épuisés en fin, comptes par rayon', () => {
    const l = construireListe(CATALOGUE, SANS_FILTRE)
    expect(handles(l)).toEqual(['whey', 'gainer', 'ashwagandha', 'barre', 'canette', 'shaker', 'isolate-epuisee'])
    expect(handles(construireListe(CATALOGUE, avec({ tri: 'ventes' })))).toEqual(['whey', 'barre', 'gainer', 'canette', 'ashwagandha', 'shaker', 'isolate-epuisee'])
    expect(l.catalogue).toBe(7)
    expect(l.rayons.map((r) => [r.cle, r.compte])).toEqual([
      ['proteines', 3],
      ['sante', 1],
      ['barres-proteinees', 2],
      ['accessoires', 1],
    ])
    expect(l.familles).toEqual([])
  })
  it('rayon et famille ; une famille vide n’a pas d’onglet', () => {
    const l = construireListe(CATALOGUE, avec({ rayon: 'proteines', famille: 'whey' }))
    expect(handles(l)).toEqual(['whey'])
    expect(l.familles.map((f) => [f.cle, f.compte])).toEqual([['whey', 1], ['isolate', 1], ['gainer', 1]])
    expect(l.total).toBe(3)
    expect(handles(construireListe(CATALOGUE, avec({ rayon: 'barres-proteinees' })))).toEqual(['barre', 'canette'])
  })
  it('parfum : seulement ce qui est en stock dans ce parfum, la carte s’ouvre dessus', () => {
    const l = construireListe(CATALOGUE, avec({ parfum: 'chocolat' }))
    // Le chocolat en 1 kg est épuisé : la carte montre le 2 kg.
    expect(l.lignes.map((x) => [x.produit.handle, x.varianteId])).toEqual([['whey', 'whey-3'], ['gainer', null]])
    expect(dansParfum(CATALOGUE[3], 'vanille')).toBeNull()
    expect(construireListe(CATALOGUE, SANS_FILTRE).parfums.map((p) => p.cle)).toEqual(['chocolat', 'vanille', 'fruits'])
  })
  it('un parfum choisi reste proposé même sans produit, pour pouvoir le retirer', () => {
    const l = construireListe(CATALOGUE, avec({ rayon: 'sante', parfum: 'vanille' }))
    expect(l.lignes).toEqual([])
    expect(l.parfums.map((p) => p.cle)).toEqual(['vanille'])
  })
  it('tri par prix : le plus bas écrit sur la carte, dans le parfum montré ; épuisés en fin', () => {
    expect(handles(construireListe(CATALOGUE, avec({ rayon: 'proteines', tri: 'prix' })))).toEqual(['whey', 'gainer', 'isolate-epuisee'])
    expect(handles(construireListe(CATALOGUE, avec({ rayon: 'proteines', tri: 'prix-desc' })))).toEqual(['gainer', 'whey', 'isolate-epuisee'])
    // En chocolat, la whey n'est plus qu'en 2 kg, à 70 € : elle passe après le gainer à 60 €.
    expect(handles(construireListe(CATALOGUE, avec({ rayon: 'proteines', parfum: 'chocolat', tri: 'prix' })))).toEqual(['gainer', 'whey'])
  })
  it('nouveautés : les plus récents d’abord, sans date en dernier', () => {
    const l = [produit('a'), produit('b', { cree: '2026-01-01' }), produit('c', { cree: '2026-12-01' })]
    expect(handles(construireListe(l, avec({ tri: 'nouveautes' })))).toEqual(['c', 'b', 'a'])
  })
  it('objectif (anciens liens) : limite le catalogue et ses rayons', () => {
    const l = construireListe(CATALOGUE, avec({ objectif: 'energie' }))
    expect(handles(l)).toEqual(['canette'])
    expect(l.rayons.map((r) => r.cle)).toEqual(['barres-proteinees'])
  })
})
