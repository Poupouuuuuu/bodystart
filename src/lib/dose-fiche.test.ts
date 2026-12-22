import { describe, expect, it } from 'vitest'
import { chiffresCles, contenance, doseDeFiche, lireTableau, prixALaDose, prixAuKilo } from './dose-fiche'

// Textes réels des fiches Shopify, relevés le 22/12/2026.
const PROTIMUSCLE = `Pour 100 g (saveur Chocolat)
Énergie | 1552 kJ / 370 kcal
Matières grasses | 3,18 g
dont acides gras saturés | 2,25 g
Glucides | 6,2 g
Protéines | 77,1 g
Par portion de 30 g : 23,1 g de protéines`
const ISO_BLEND = `Pour 100 g (saveur Chocolat)
Énergie | 1544 kJ / 366 kcal
Protéines | 79,7 g
Par portion de 30 g : 23,9 g de protéines (Vanille : 23,3 g ; Choco-cookie : 23,0 g)`
const CLEAR_FUSION = `Portion | 24 g (2 mesures), ~20 doses
Énergie | 358 kcal (100 g) · 86 kcal (dose)
Protéines | 85 g (100 g) · 20 g (dose)`
const ISO_FRENCH = `Pour 100 g (Vanille / Triple Chocolat)
Énergie | 396,4 / 392,6 kcal
Protéines | 79 / 77 g
Par portion de 30 g : 23,7 g (vanille) / 23,1 g (chocolat) de protéines`

const nbsp = (s: string | null) => s?.replace(/[\u00a0\u202f]/g, ' ') ?? null
const prix = (montant: number, format: string | null, meta: string | null, valeurs: string) => {
  const q = contenance(format, meta, 'Produit')
  return [nbsp(prixAuKilo(montant, q)), nbsp(prixALaDose(montant, q, doseDeFiche(valeurs, meta)))]
}

describe('prix au kilo et à la dose, selon le format choisi', () => {
  it('Whey Native Protimuscle : 500 g, 1 kg et 2,25 kg', () => {
    const meta = '500 g / 1 kg / 2,25 kg'
    expect(prix(89.9, '2,25 kg', meta, PROTIMUSCLE)).toEqual(['39,96 € le kilo', '75 portions de 30 g, soit 1,20 € la portion'])
    expect(prix(44.9, '1 kg', meta, PROTIMUSCLE)).toEqual(['44,90 € le kilo', '33 portions de 30 g, soit 1,36 € la portion'])
    expect(prix(23.9, '500 g', meta, PROTIMUSCLE)).toEqual(['47,80 € le kilo', '16 portions de 30 g, soit 1,49 € la portion'])
  })

  it('« 900 g (30 doses) / 1,8 kg (60 doses) » : un nombre de doses n’est pas un poids de dose', () => {
    const meta = '900 g (30 doses) / 1,8 kg (60 doses)'
    expect(prix(89.9, '1,8 kg', meta, ISO_BLEND)[1]).toBe('60 portions de 30 g, soit 1,50 € la portion')
  })

  it('« 24 g (2 mesures) » : la dose fait 24 g, pas la mesure', () => {
    expect(prix(36.9, null, '500 g, environ 20 doses de 24 g (2 mesures)', CLEAR_FUSION)).toEqual([
      '73,80 € le kilo',
      '20 doses de 24 g, soit 1,84 € la dose',
    ])
  })

  it('2,01 kg de 30 g : 67 doses, malgré les divisions décimales', () => {
    expect(prix(79.9, '2,01 kg', null, PROTIMUSCLE)[1]).toMatch(/^67 portions/)
  })

  it('format écrit à l’anglaise, gélules, litres', () => {
    expect(contenance('2.27kg', null, 'x')).toEqual({ valeur: 2270, unite: 'g' })
    const gelules = contenance(null, '90 gélules', 'x')
    expect(prixAuKilo(19.9, gelules)).toBeNull()
    expect(nbsp(prixALaDose(19.9, gelules, doseDeFiche('Pour 3 gélules | Quantité\nMagnésium | 300 mg', null)))).toBeNull()
    expect(nbsp(prixAuKilo(2.9, contenance(null, '500 ml', 'x')))).toBe('5,80 € le litre')
  })
})

describe('un doute : pas de dose, le prix au kilo seul', () => {
  it('fourchette « 11,5 à 15,5 g selon la saveur »', () => {
    const v = 'Ingrédient | Par dose (11,5 à 15,5 g selon la saveur)\nBCAA | 8 g'
    expect(doseDeFiche(v, '30 doses de 11,5 à 15,5 g')).toBeNull()
    expect(prix(29.9, '400 g', null, v)).toEqual(['74,75 € le kilo', null])
  })

  it('la fiche se contredit : « 48 prises de 10 ml » et un tableau pour 15 ml', () => {
    expect(doseDeFiche('Actif | Pour 15 ml\nL-carnitine | 3 g', 'Flacon de 480 ml (48 prises de 10 ml)')).toBeNull()
  })

  it('plusieurs contenances et pas de format de variante : rien', () => {
    expect(contenance(null, '500 g / 1 kg', 'Produit')).toBeNull()
    expect(prixAuKilo(10, null)).toBeNull()
    expect(prixALaDose(10, null, null)).toBeNull()
  })
})

describe('chiffres clés', () => {
  const lus = (v: string, meta: string | null = null) => {
    const c = chiffresCles(v, doseDeFiche(v, meta))
    return c && { ...c, chiffres: c.chiffres.map((x) => nbsp(`${x.valeur} ${x.texte}`)) }
  }

  it('par portion puis pour 100 g, avec le parfum du tableau', () => {
    expect(lus(PROTIMUSCLE)).toEqual({
      chiffres: ['23,1 g de protéines par portion de 30 g', '77,1 g de protéines pour 100 g', '370 kcal pour 100 g'],
      parfum: 'Chocolat',
    })
  })

  it('« 85 g (100 g) · 20 g (dose) » : jamais 85 g par dose de 24 g', () => {
    expect(lus(CLEAR_FUSION, '500 g, environ 20 doses de 24 g (2 mesures)')).toBeNull()
  })

  it('un chiffre par parfum dans la même case : rien', () => {
    expect(lus(ISO_FRENCH)).toBeNull()
  })

  it('fiche sans tableau : rien', () => {
    expect(chiffresCles(null, null)).toBeNull()
    expect(chiffresCles('Texte libre', null)).toBeNull()
  })
})

describe('lireTableau', () => {
  it('titre seul au-dessus : en-tête de la colonne, la 1re ligne reste une donnée', () => {
    const t = lireTableau(PROTIMUSCLE)!
    expect(t.entetes).toEqual(['', 'Pour 100 g (saveur Chocolat)'])
    expect(t.lignes[0].cellules).toEqual(['Énergie', '1552 kJ / 370 kcal'])
    expect(t.lignes.filter((l) => l.detail)).toHaveLength(1)
    expect(t.notes).toEqual(['Par portion de 30 g : 23,1 g de protéines'])
  })
})
