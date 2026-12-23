import { describe, expect, it } from 'vitest'
import {
  construireChoix,
  formatsVusDe,
  parfumDeVariante,
  parfumEnStock,
  photoDe,
  prixAffiches,
  varianteDuFormat,
  varianteMontree,
  type VarianteBrute,
} from './choix-carte'

const eur = (n: number) => ({ amount: String(n), currencyCode: 'EUR' })
const v = (n: number, options: Record<string, string>, prix: number, plus: Partial<VarianteBrute> = {}): VarianteBrute => ({
  id: `gid://shopify/ProductVariant/${n}`,
  availableForSale: true,
  price: eur(prix),
  compareAtPrice: null,
  selectedOptions: Object.entries(options).map(([name, value]) => ({ name, value })),
  image: null,
  ...plus,
})
const photo = (url: string) => ({ image: { url } })
const vide = { availableForSale: false }

// Relevé réel de Native Iso Blend (22/12/2026) : 1,8 kg vide en Vanille,
// 900 g vide en Choco-cookie.
const ISO = construireChoix(
  [
    v(1, { Saveur: 'Vanille', Poids: '900 g' }, 39.9, photo('van-900')),
    v(2, { Saveur: 'Vanille', Poids: '1,8 kg' }, 74.9, { ...photo('van-1800'), ...vide }),
    v(3, { Saveur: 'Chocolat', Poids: '900 g' }, 39.9, photo('cho-900')),
    v(4, { Saveur: 'Chocolat', Poids: '1,8 kg' }, 74.9, photo('cho-1800')),
    v(5, { Saveur: 'Choco-cookie', Poids: '900 g' }, 39.9, { ...photo('coo-900'), ...vide }),
    v(6, { Saveur: 'Choco-cookie', Poids: '1,8 kg' }, 74.9, photo('coo-1800')),
  ],
  { imagePrincipale: 'van-900' }
)!
const n = (c: { parfums?: string[] }, nom: string) => c.parfums!.indexOf(nom)

describe('Iso Blend : deux règles du 22/12/2026', () => {
  it('s’ouvre sur le parfum qui a le plus de formats en stock, dans le plus grand', () => {
    expect(ISO.parfums).toEqual(['Chocolat', 'Vanille', 'Choco-cookie'])
    expect(ISO.formats).toEqual(['900 g', '1,8 kg'])
    expect(varianteMontree(ISO, 0)).toBe('4')
    expect(photoDe(ISO, '4')).toEqual({ url: 'cho-1800' })
  })
  it('jamais un format épuisé tant qu’un autre est en stock', () => {
    expect(varianteMontree(ISO, n(ISO, 'Vanille'))).toBe('1')
    expect(varianteMontree(ISO, n(ISO, 'Choco-cookie'))).toBe('6')
  })
  it('un format vide ici mais en stock ailleurs renvoie vers l’autre parfum', () => {
    expect(formatsVusDe(ISO, n(ISO, 'Vanille'))).toMatchObject([
      { libelle: '900 g', etat: 'stock', id: 'gid://shopify/ProductVariant/1', prix: { amount: '39.90' } },
      { libelle: '1,8 kg', etat: 'ailleurs', parfum: 0 },
    ])
    expect(formatsVusDe(ISO, n(ISO, 'Choco-cookie'))[0]).toMatchObject({ etat: 'ailleurs', parfum: 0 })
  })
  it('chaque format en stock avec son prix', () => {
    const texte = (p: number) => prixAffiches(ISO, p).map((f) => `${f.prix!.amount} ${f.libelle}`)
    expect(texte(0)).toEqual(['39.90 900 g', '74.90 1,8 kg'])
    expect(texte(1)).toEqual(['39.90 900 g'])
  })
})

describe('photos', () => {
  // Isolate Zero : sans photo à elle, une variante porte l'image principale.
  const zero = construireChoix(
    [
      v(1, { Saveur: 'Vanilla', Poids: '2kg' }, 80, photo('principale')),
      v(2, { Saveur: 'Vanilla', Poids: '900g' }, 40, photo('van-900')),
      v(3, { Saveur: 'Strawberry', Poids: '900g' }, 40, photo('fraise-900')),
      v(4, { Saveur: 'Strawberry', Poids: '2kg' }, 80, photo('principale')),
      v(5, { Saveur: 'Cookie Dough', Poids: '2kg' }, 80, photo('principale')),
    ],
    { imagePrincipale: 'principale' }
  )!
  it('un parfum sans photo de ce format : l’autre format, signalé', () => {
    expect(photoDe(zero, '4')).toEqual({ url: 'fraise-900', autreFormat: '900g' })
  })
  it('un parfum sans aucune photo : image principale, signalée', () => {
    expect(photoDe(zero, '5')).toEqual({ url: null, autreParfum: true })
  })
  it('à nombre de formats égal, le parfum photographié passe devant', () => {
    expect(zero.parfums).toEqual(['Vanilla', 'Strawberry', 'Cookie Dough'])
    const c = construireChoix(
      [v(1, { Saveur: 'A' }, 10), v(2, { Saveur: 'B' }, 10, photo('b')), v(3, { Saveur: 'C' }, 10, { ...photo('c'), ...vide })],
      {}
    )!
    expect(c.parfums).toEqual(['B', 'A', 'C'])
  })
  it('variante inconnue : image principale, sans mention', () => {
    expect(photoDe(zero, null)).toEqual({ url: null })
  })
})

describe('stock et prix', () => {
  const c = construireChoix(
    [
      v(1, { Saveur: 'Vanille', Format: '1 kg' }, 44.9, vide),
      v(2, { Saveur: 'Chocolat', Format: '2,25 kg' }, 89.9),
      v(3, { Saveur: 'Chocolat', Format: '500 g' }, 23.9, { compareAtPrice: eur(29.9) }),
      v(4, { Saveur: 'Fraise', Format: '1 kg' }, 44.9, { currentlyNotInStock: true }),
    ],
    {}
  )!
  it('précommande à 0 = épuisé ; un format que personne n’a en stock est épuisé partout', () => {
    expect(parfumEnStock(c, n(c, 'Fraise'))).toBe(false)
    expect(formatsVusDe(c, 0).map((f) => f.etat)).toEqual(['stock', 'epuise', 'stock'])
  })
  it('parfum épuisé : son prix le plus bas reste écrit', () => {
    expect(prixAffiches(c, n(c, 'Vanille'))).toMatchObject([{ libelle: '1 kg', prix: { amount: '44.90' } }])
  })
  it('prix barré gardé seulement s’il est supérieur', () => {
    expect(prixAffiches(c, 0)[0].barre).toEqual({ amount: '29.90', currencyCode: 'EUR' })
    expect(prixAffiches(c, 0)[1].barre).toBeUndefined()
  })
  it('parfum d’une variante trouvée par la recherche ou un filtre', () => {
    expect(parfumDeVariante(c, '4')).toBe(n(c, 'Fraise'))
    expect(parfumDeVariante(c, '999')).toBeNull()
  })
})

describe('formats', () => {
  const formats = (option: string, ...valeurs: [string, number][]) =>
    construireChoix(valeurs.map(([x, prix], i) => v(i + 1, { [option]: x }, prix)), {})!.formats
  it('triés par quantité, kg et g confondus, même si le grand coûte moins cher', () => {
    expect(formats('Poids', ['2.27kg', 30], ['750g', 40])).toEqual(['750g', '2.27kg'])
    expect(formats('Format', ['120 gélules', 30], ['60 gélules', 20])).toEqual(['60 gélules', '120 gélules'])
  })
  it('au prix quand rien ne se compare', () => {
    expect(formats('Format', ['Grand', 30], ['Petit', 20])).toEqual(['Petit', 'Grand'])
  })
  it('parfum seul : le format de la fiche sert de libellé', () => {
    const deux = [v(1, { Saveur: 'A' }, 10), v(2, { Saveur: 'B' }, 10)]
    expect(construireChoix(deux, { formatSeul: '1,5 kg' })!.formats).toEqual(['1,5 kg'])
    expect(construireChoix(deux)!.formats).toEqual([''])
  })
  it('sans parfum : couleur ou taille annoncée', () => {
    const c = construireChoix([v(1, { Couleur: 'Noir' }, 10), v(2, { Couleur: 'Bordeaux' }, 10)])!
    expect(c.parfums).toBeUndefined()
    expect(c.axe).toBe('couleur')
    expect(c.formats).toEqual(['Noir', 'Bordeaux'])
  })
})

describe('pas de choix sur la carte', () => {
  it('une variante, deux options sans parfum, trois options, variante sans identifiant', () => {
    expect(construireChoix([v(1, { Saveur: 'A' }, 10)])).toBeNull()
    const pack = (a: string, b: string, i: number) => v(i, { 'Parfum de la whey': a, 'Parfum de la crème de riz': b }, 10)
    expect(construireChoix([pack('A', 'B', 1), pack('A', 'C', 2)])).toBeNull()
    const trois = (i: number) => v(i, { Saveur: `s${i}`, Format: '1 kg', Lot: '1' }, 10)
    expect(construireChoix([trois(1), trois(2)])).toBeNull()
    expect(construireChoix([v(1, { Saveur: 'A' }, 10), { ...v(2, { Saveur: 'B' }, 10), id: undefined }])).toBeNull()
  })
})

describe('varianteDuFormat', () => {
  it('le premier parfum en stock dans ce format, espaces ignorés ; sinon rien', () => {
    expect(['4', '6']).toContain(varianteDuFormat(ISO, '1,8 kg'))
    expect(varianteDuFormat(ISO, '1,8kg')).toBe(varianteDuFormat(ISO, '1,8 kg'))
    expect(['1', '3']).toContain(varianteDuFormat(ISO, '900 g'))
    expect(varianteDuFormat(ISO, '5 kg')).toBeNull()
  })
})
