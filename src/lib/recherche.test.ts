import { describe, it, expect } from 'vitest'
import { motsRecherche, normaliser, rechercher, rechercherCorrige, rechercherDetail, rechercherProches, type Recherchable } from './recherche'
// Fiches publiées sur le site le 17/10/2026 (titre, marque, type, étiquettes,
// disponibilité), dans l'ordre réel du catalogue (meilleures ventes, épuisés
// à la fin). Descriptions : extraits, seulement sur les accessoires testés.
// Variantes réelles (parfums, formats) sur 11 fiches : wheys, crèmes de riz,
// Mutant Mass, Crunch Bar, Clear Whey.
import catalogue from './fixtures/catalogue-recherche-2026-10-17.json'

type Fiche = Recherchable & { handle: string }
const CAT = catalogue as Fiche[]
const handles = (q: string, n?: number) => rechercher(CAT, q).slice(0, n).map((p) => p.handle)

describe('normalisation', () => {
  it('accents, casse, ponctuation, œ', () => {
    expect(normaliser('Protéine d’Œuf')).toBe('proteine d oeuf')
    expect(normaliser('CRÉATINE')).toBe('creatine')
    expect(normaliser('Pré-workout')).toBe('preworkout')
    expect(normaliser('pre workout')).toBe('preworkout')
    expect(normaliser('Prise de masse')).toBe('gainer')
    expect(normaliser('Acides aminés')).toBe('acidesamines')
  })
  it('mots de la recherche : singulier, sans mots vides ni doublons', () => {
    expect(motsRecherche('Les protéines de la whey')).toEqual(['proteine', 'whey'])
    expect(motsRecherche('  ')).toEqual([])
  })
})

describe('bugs du 17/10/2026 (client en boutique)', () => {
  const ESSENTIELS = ['iso-zero-100-whey', 'isolate-zero-per4m-whey-isolate', 'native-iso-blend', 'whey-native-protimuscle']

  it('« proteine » et « protéine » : même liste, les whey et isolats du rayon dans les 12 premiers', () => {
    const sans = handles('proteine')
    expect(handles('protéine')).toEqual(sans)
    expect(handles('PROTEINES')).toEqual(sans)
    for (const h of ESSENTIELS) expect(sans.slice(0, 12), h).toContain(h)
    expect(sans.slice(0, 2)).toEqual(['iso-zero-100-whey', 'whey-native-protimuscle'])
  })

  it('« proteine » : le rayon Protéines avant les cookies, muesli et eau protéinée', () => {
    const r = handles('proteine')
    const dernierDuRayon = Math.max(...r.map((h, i) => (CAT.find((p) => p.handle === h)!.productType === 'Protéines' ? i : -1)))
    for (const h of ['critical-cookie-cookie-proteine-73-g', 'muesli-proteine-chocolat', 'protein-water-on-eau-proteinee-350-ml']) {
      expect(r.indexOf(h), h).toBeGreaterThan(dernierDuRayon)
    }
  })

  it('« proteine » : gainers en fin de rayon, en tête sur « gainer »', () => {
    const r = handles('proteine')
    expect(r.indexOf('mutant-mass')).toBeGreaterThan(r.indexOf('native-iso-blend'))
    expect(handles('gainer', 4)).toEqual([
      'game-changer-mass-gainer-3-kg',
      'metabolic-mass-gainer-6-kg',
      'critical-mass-gainer-6-kg',
      'mutant-mass',
    ])
  })

  it('« whey » : pas de shaker, ni en premier ni ailleurs', () => {
    const r = rechercher(CAT, 'whey')
    expect(r[0].productType).toBe('Protéines')
    expect(r.some((p) => p.productType === 'Accessoires')).toBe(false)
  })

  it('« creatine » = « créatine » : le rayon seul, sans entonnoir ni shaker (cités en description)', () => {
    expect(handles('creatine')).toEqual(handles('créatine'))
    expect(handles('creatine')).toEqual([
      'dedicated-nutrition-micronized-creatine-monohydrate',
      'clear-pro-creatine',
      'creatine-monohydrate-dy-300-g-neutre',
      'the-creatine-creatine-aromatisee-400-g',
      'mutant-creatine-300-g',
    ])
  })
})

describe('classement', () => {
  it('en stock avant les ruptures, ruptures toujours trouvables', () => {
    const r = rechercher(CAT, 'creatine')
    const premiereRupture = r.findIndex((p) => !p.availableForSale)
    expect(premiereRupture).toBeGreaterThan(0)
    expect(r.slice(premiereRupture).every((p) => !p.availableForSale)).toBe(true)
  })

  it('accessoires après les compléments, sauf recherche d’accessoire', () => {
    const favre = handles('eric favre')
    expect(favre.indexOf('shaker-fit-eric-favre-500-ml-bleu')).toBeGreaterThan(favre.indexOf('iso-zero-100-whey'))
    expect(handles('shaker', 3)).toEqual([
      'shaker-fit-eric-favre-500-ml-bleu',
      'smartshake-slim-series-shaker-500-ml',
      'shaker-skill-nutrition-700-ml',
    ])
  })

  it('titre avant étiquette hors rayon (« whey » : Whey Native avant Native Iso Blend)', () => {
    const r = handles('whey')
    expect(r.indexOf('whey-native-protimuscle')).toBeLessThan(r.indexOf('native-iso-blend'))
  })

  it('marque : « nutrimuscle » trouve ses fiches', () => {
    expect(handles('nutrimuscle')).toEqual(expect.arrayContaining(['whey-native-protimuscle', 'native-iso-blend', 'creme-de-riz-bio']))
  })

  it('tous les mots doivent être trouvés', () => {
    expect(handles('whey isolate')).toContain('isolate-zero-per4m-whey-isolate')
    expect(handles('whey isolate')).not.toContain('whey-native-protimuscle')
    expect(handles('chocolat licorne')).toEqual([])
  })

  it('début de mot pendant la saisie (le rayon d’abord : « crea » trouve aussi Cream of Rice, après)', () => {
    expect(handles('crea', 5)).toEqual(handles('creatine'))
    expect(handles('crea')).toContain('cream-of-rice-per4m-creme-de-riz-2-kg')
    expect(handles('nutrim').length).toBeGreaterThan(0)
  })

  it('description en dernier recours seulement', () => {
    // « entonnoir » est dans un titre : la fiche sort par son titre
    expect(handles('entonnoir')).toEqual(['funnel-entonnoir-doseur'])
    // « transporter » n'est que dans une description : elle sert, faute de mieux
    expect(handles('transporter')).toEqual(['funnel-entonnoir-doseur'])
  })
})

describe('synonymes', () => {
  it('iso ↔ isolate', () => {
    const r = handles('iso')
    for (const h of ['iso-zero-100-whey', 'isolate-zero-per4m-whey-isolate', 'native-iso-blend', 'clear-whey-isolate-500-g']) {
      expect(r, h).toContain(h)
    }
    expect(handles('isolate')).toContain('iso-zero-100-whey')
  })

  it('végétale → protéines végétales, mélange → mix (sous-catégories du 18/11/2026)', () => {
    for (const q of ['végétale', 'protéine végétale', 'vegetal']) {
      expect(handles(q, 4), q).toEqual(expect.arrayContaining(['iso-french-vegan', 'tri-source-protein-vegan']))
    }
    const mix: Fiche[] = [
      { handle: 'iso-fusion-protein', title: 'Iso Fusion Protein', productType: 'Protéines', vendor: 'Eric Favre', tags: ['mix'], availableForSale: true },
      { handle: 'mutant-mass', title: 'Mutant Mass', productType: 'Protéines', vendor: 'Mutant', tags: ['gainer'], availableForSale: true },
    ]
    expect(rechercher(mix, 'mélange').map((p) => p.handle)).toEqual(['iso-fusion-protein'])
    expect(rechercher(mix, 'mix').map((p) => p.handle)).toEqual(['iso-fusion-protein'])
  })

  it('gainer ↔ prise de masse', () => {
    expect(handles('prise de masse')).toEqual(handles('gainer'))
  })

  it('bcaa et eaa → rayon acides aminés, les fiches qui le nomment d’abord', () => {
    const bcaa = rechercher(CAT, 'bcaa')
    // Toutes les fiches qui portent « BCAA » dans le titre, avant « Acides
    // Aminés Essentiels - EAA » (trouvée par l'élargissement, vu en preview)
    const avecBcaa = bcaa.filter((p) => /bcaa/i.test(p.title) && p.availableForSale)
    expect(bcaa.slice(0, avecBcaa.length)).toEqual(avecBcaa)
    expect(bcaa.map((p) => p.handle)).toContain('acides-amines-essentiels-eaa')
    expect(bcaa.map((p) => p.handle)).toContain('hit-eaa')
    const eaa = rechercher(CAT, 'eaa')
    expect(/eaa/i.test(eaa[0].title)).toBe(true)
    expect(eaa.map((p) => p.handle)).toContain('mutant-hardcore-bcaa')
  })

  it('preworkout, pre workout, pré-workout, pré-entraînement : même liste', () => {
    const ref = handles('pré-workout')
    expect(ref).toContain('french-pump-pre-workout')
    for (const q of ['preworkout', 'pre workout', 'pré-entraînement']) expect(handles(q), q).toEqual(ref)
  })

  it('protein (anglais) = proteine', () => {
    expect(handles('protein', 12)).toEqual(handles('proteine', 12))
  })
})

describe('recherches qui trouvaient mal (Digital, 25/12/2026)', () => {
  const pareil = (a: string, b: string) => {
    expect(handles(b).length, b).toBeGreaterThan(0)
    expect(handles(a), a).toEqual(handles(b))
  }
  it('collé, inversé ou en anglais : même liste', () => {
    pareil('whey clear', 'clear whey')
    pareil('weight gainer', 'gainer')
    const carnitine: Fiche[] = [{ handle: 'c', title: 'L-Carnitine 1500', productType: 'Santé', tags: [], availableForSale: true }]
    for (const q of ['lcarnitine', 'l-carnitine', 'l carnitine', 'carnitine']) expect(rechercher(carnitine, q).map((p) => p.handle), q).toEqual(['c'])
    expect(handles('cream of rice')).toEqual(expect.arrayContaining(handles('crème de riz')))
  })
  it('oméga 3 : avec ou sans espace, et par EPA / DHA', () => {
    const omega: Fiche[] = [
      { handle: 'dy', title: 'Omega 3 Fish Oil - EPA / DHA', productType: 'Santé', tags: ['omega'], availableForSale: true },
      { handle: 'ostrovit', title: 'Oméga 3 Ultra', productType: 'Santé', tags: [], availableForSale: true },
      { handle: 'd3', title: 'Vitamine D3', productType: 'Santé', tags: [], availableForSale: true },
    ]
    for (const q of ['omega3', 'oméga 3', 'omega', 'epa dha']) expect(rechercher(omega, q).map((p) => p.handle), q).toEqual(['dy', 'ostrovit'])
  })
  it('« dorian yates » trouve la marque DY', () => {
    const dy: Fiche[] = [
      { handle: 'dy', title: 'The Glutamine', vendor: 'DY Nutrition', productType: 'Acides aminés', tags: [], availableForSale: true },
      { handle: 'autre', title: 'Glutamine', vendor: 'Mutant', productType: 'Acides aminés', tags: [], availableForSale: true },
    ]
    for (const q of ['dorian yates', 'dorian', 'dy', 'dy nutrition']) expect(rechercher(dy, q).map((p) => p.handle), q).toEqual(['dy'])
  })
  it('une faute de frappe : corrigée seulement si le mot est inconnu', () => {
    for (const [faute, juste] of [['colagene', 'collagène'], ['creatne', 'créatine'], ['wheey', 'whey'], ['proteien', 'protéine'], ['gaineur', 'gainer']]) pareil(faute, juste)
    const electro: Fiche[] = [{ handle: 'e', title: 'Electrolyte Powder', productType: 'Hydratation', tags: [], availableForSale: true }]
    expect(rechercher(electro, 'électrolites').map((p) => p.handle)).toEqual(['e'])
  })
  it('ce qui a été cherché à la place est rendu, avec les accents des fiches', () => {
    const corrigee = (q: string) => rechercherCorrige(CAT, q).corrigee
    expect(corrigee('colagene')).toBe('collagène')
    expect(corrigee('whey vanile')).toMatch(/^whey vanill[ae]$/)
    // Même mot écrit autrement, ou trouvé tel quel : ce n'est pas une correction.
    for (const q of ['whey', 'creatine', 'weight gainer', 'cream of rice', 'zzqxw']) expect(corrigee(q), q).toBeNull()
    expect(rechercherProches(CAT, 'colagene chaussures')?.mots).toBe('collagène')
  })
  it('une marque ou un parfum du catalogue n’est jamais remplacé, même sans résultat', () => {
    const existants = new Set(CAT.flatMap((p) => [p.vendor ?? '', ...(p.variantes ?? []).map((v) => v.title)]).flatMap((t) => motsRecherche(t)))
    expect(existants.size).toBeGreaterThan(40)
    for (const mot of existants) {
      expect(rechercherCorrige(CAT, mot).corrigee, mot).toBeNull()
      expect(rechercherCorrige(CAT, `${mot} chaussures`).corrigee, mot).toBeNull()
    }
  })
  it('« pump » : les produits de ce nom d’abord, puis les pré-workouts en stock', () => {
    const pre = (handle: string, title: string, tags: string[], availableForSale = true): Fiche => ({ handle, title, vendor: 'X', productType: 'Pré-workout', tags, availableForSale })
    const fiches = [pre('vapor', 'Vapor X5', ['pre-workout']), pre('moonstruck', 'Moonstruck II ZERO', ['pre-workout', 'pump']), pre('pump-3g', 'Pump 3G', ['pre-workout']), pre('pump-oxide', 'Pump Nitric Oxide', ['pump'], false)]
    // En stock avant les ruptures, comme partout.
    expect(rechercher(fiches, 'pump').map((p) => p.handle)).toEqual(['pump-3g', 'moonstruck', 'vapor', 'pump-oxide'])
  })
  it('un mot inventé, trop court ou trop loin : toujours rien', () => {
    for (const q of ['zzqxw', 'ghey', 'vélo', 'chaussures']) expect(handles(q), q).toEqual([])
  })
})

describe('parfums et formats (variantes)', () => {
  const detail = (q: string) =>
    rechercherDetail(CAT, q).map((r) => [r.produit.handle, r.variante?.title ?? null] as const)
  const variante = (q: string, handle: string) => detail(q).find(([h]) => h === handle)?.[1]

  it('« whey vanille » : les whey qui ont un parfum vanille (français ou anglais), ouvertes sur ce parfum', () => {
    const r = detail('whey vanille')
    expect(r.map(([h]) => h)).toEqual(
      expect.arrayContaining(['iso-zero-100-whey', 'whey-native-protimuscle', 'isolate-native-whey-mix-musclewhey', 'native-iso-blend', 'isolate-zero-per4m-whey-isolate'])
    )
    expect(r.map(([h]) => h)).not.toContain('clear-whey-isolate-500-g') // pas de vanille
    expect(variante('whey vanille', 'iso-zero-100-whey')).toBe('Vanille')
    expect(variante('whey vanille', 'whey-native-protimuscle')).toBe('Vanille / 1 kg')
    expect(variante('whey vanille', 'isolate-zero-per4m-whey-isolate')).toBe('Vanilla Creme / 2kg')
  })

  it('« crème de riz chocolat » : les trois crèmes de riz, sur leur parfum chocolat', () => {
    const r = detail('crème de riz chocolat')
    expect(r).toEqual(
      expect.arrayContaining([
        ['creme-de-riz-bio', 'Chocolat'],
        ['cream-of-rice-creme-de-riz-2-kg', 'Chocolate Fudge'],
        ['cream-of-rice-per4m-creme-de-riz-2-kg', 'White Chocolate Hazelnut'],
      ])
    )
    expect(r).toHaveLength(3)
  })

  it('parfum en stock d’abord ; parfum épuisé : la fiche passe après, toujours trouvable', () => {
    // Musclewhey : seul le Chocolat existe, épuisé
    const r = detail('whey chocolat')
    const i = r.findIndex(([h]) => h === 'isolate-native-whey-mix-musclewhey')
    expect(r[i][1]).toBe('Chocolat')
    expect(i).toBeGreaterThan(r.findIndex(([h]) => h === 'native-iso-blend'))
    // Native Iso Blend : Chocolat 900 g en stock, choisi plutôt que 1,8 kg épuisé
    expect(variante('whey chocolat', 'native-iso-blend')).toBe('Chocolat / 900 g')
  })

  it('« whey fraise » et « whey strawberry » : même fiches', () => {
    const fr = detail('whey fraise').map(([h]) => h)
    expect(fr).toEqual(['whey-native-protimuscle', 'isolate-zero-per4m-whey-isolate'])
    expect(detail('whey strawberry').map(([h]) => h)).toEqual(fr)
    expect(variante('whey fraise', 'whey-native-protimuscle')).toBe('Fraise / 1 kg')
  })

  it('format : « 1 kg » = « 1kg », la variante de ce format', () => {
    expect(variante('protimuscle 1kg', 'whey-native-protimuscle')).toBe('Chocolat / 1 kg')
    expect(variante('protimuscle vanille 2,25 kg', 'whey-native-protimuscle')).toBe('Vanille / 2,25 kg')
  })

  it('sans parfum demandé : pas de variante, ordre inchangé', () => {
    expect(rechercherDetail(CAT, 'whey').every((r) => r.variante === null)).toBe(true)
    expect(rechercherDetail(CAT, 'proteine').every((r) => r.variante === null)).toBe(true)
  })

  it('la variante rendue garde ses champs (prix) pour afficher SON prix', () => {
    const fiches = [
      {
        title: 'Whey Native Protimuscle',
        productType: 'Protéines',
        variantes: [
          { id: 'gid://shopify/ProductVariant/1', title: 'Vanille / 500 g', availableForSale: true, price: { amount: '23.90', currencyCode: 'EUR' } },
          { id: 'gid://shopify/ProductVariant/2', title: 'Vanille / 1 kg', availableForSale: true, price: { amount: '39.90', currencyCode: 'EUR' } },
        ],
      },
    ]
    const [r] = rechercherDetail(fiches, 'protimuscle vanille 1kg')
    expect(r.variante).toBe(fiches[0].variantes[1])
    expect(r.variante?.price.amount).toBe('39.90')
  })

  it('deux parfums différents : la fiche est trouvée, sans variante imposée', () => {
    expect(detail('iso zero vanille pistache')).toEqual([['iso-zero-100-whey', null]])
  })
})
