import { describe, it, expect } from 'vitest'
import { CREATINE_EN_PREMIER, WHEY_EN_PREMIER, familyOf, isAutoPromotable, pickComplements,
  AVEC_COLLAGENE,
} from './merchandising'

// Types et marques réels du catalogue (08/10/2026).
const p = (handle: string, productType: string, vendor = 'DY Nutrition', tags: string[] = [], availableForSale = true) => ({
  handle, productType, vendor, tags, availableForSale,
})
const POOL = [
  p('iso-zero-100-whey', 'Protéines', 'Eric Favre'),
  p('whey-native-protimuscle', 'Protéines', 'Nutrimuscle'),
  p('shadowhey-isolate', 'Protéines'),
  p('mutant-mass', 'Protéines', 'Mutant', ['gainer']),
  p('clear-pro-creatine', 'Créatine', 'Eric Favre'),
  p('creatine-dedicated', 'Créatine', 'Dedicated'),
  p('creatine-dy', 'Créatine'),
  p('shaker-eric-favre', 'Accessoires', 'Eric Favre', ['shaker']),
  p('shaker-skill', 'Accessoires', 'Skill Nutrition', ['shaker']),
  p('t-shirt', 'Accessoires', 'MuscleTech', ['vetement']),
  p('cream-of-rice', 'Glucides', 'Trained by JP'),
  p('crunch-bar', 'Barres protéinées', 'Warrior'),
  p('critical-cookie', 'Snacks', 'Applied Nutrition'),
  p('french-pump', 'Pré-workout', 'French Nutrition'),
  p('c4-energy', 'Boissons', 'Cellucor'),
  p('creatine-epuisee', 'Créatine', 'Mutant', [], false),
]

describe('marques exclues des blocs automatiques', () => {
  it('Eric Favre et French Nutrition, casse et accents ignorés', () => {
    expect(isAutoPromotable({ vendor: 'Eric Favre' })).toBe(false)
    expect(isAutoPromotable({ vendor: 'french nutrition' })).toBe(false)
    expect(isAutoPromotable({ vendor: 'Nutrimuscle' })).toBe(true)
    expect(isAutoPromotable({ vendor: null })).toBe(true)
  })
})

describe('familyOf', () => {
  it('type Shopify, gainer et shaker par étiquette', () => {
    expect(familyOf(p('x', 'Protéines'))).toBe('proteine')
    expect(familyOf(p('x', 'Protéines', 'Mutant', ['gainer']))).toBe('gainer')
    expect(familyOf(p('x', 'Accessoires', 'x', ['shaker']))).toBe('shaker')
    expect(familyOf(p('x', 'Accessoires', 'x', ['vetement']))).toBe('accessoire')
    expect(familyOf(p('x', 'Barres protéinées'))).toBe('collation')
    expect(familyOf(p('x', 'Snacks'))).toBe('collation')
    expect(familyOf(p('x', 'Boosters'))).toBe('pre-workout')
    expect(familyOf({ productType: null })).toBe('autre')
  })
})

describe('pickComplements', () => {
  it('sous une whey : créatine, shaker, crème de riz, collation, jamais une whey ni un gainer', () => {
    const out = pickComplements(POOL[1], POOL).map((x) => x.handle)
    expect(out).toEqual(['creatine-dedicated', 'shaker-skill', 'cream-of-rice', 'crunch-bar'])
  })
  it('marques exclues et produits épuisés jamais proposés', () => {
    const out = pickComplements(p('whey', 'Protéines'), POOL, 10).map((x) => x.handle)
    expect(out).not.toContain('clear-pro-creatine')
    expect(out).not.toContain('shaker-eric-favre')
    expect(out).not.toContain('creatine-epuisee')
  })
  it('un seul produit par famille, quitte à en proposer moins', () => {
    const out = pickComplements(p('whey', 'Protéines'), POOL, 10).map((x) => x.handle)
    expect(out).toEqual(['creatine-dedicated', 'shaker-skill', 'cream-of-rice', 'crunch-bar'])
  })
  it('trois familles seulement : un shaker, sinon une barre, si pas déjà là et en stock', () => {
    const sante = p('magnesium', 'Santé')
    expect(pickComplements(sante, POOL).map((x) => x.handle)).toEqual(['crunch-bar', 'creatine-dedicated', 'whey-native-protimuscle', 'shaker-skill'])
    // Pré-workout : créatine, acides aminés, shaker ; une barre complète.
    const pool = [...POOL, p('eaa', 'Acides aminés')]
    expect(pickComplements(p('pump', 'Pré-workout'), pool).map((x) => x.handle)).toEqual(['creatine-dedicated', 'eaa', 'shaker-skill', 'crunch-bar'])
    // Aucun shaker en stock : la barre prend sa place, sans doublon.
    const sansShaker = pool.map((x) => (x.tags.includes('shaker') ? { ...x, availableForSale: false } : x))
    expect(pickComplements(p('riz', 'Glucides'), sansShaker).map((x) => x.handle)).toEqual(['whey-native-protimuscle', 'creatine-dedicated', 'crunch-bar'])
  })
  it('jamais la famille de la fiche en complément (shaker sous un shaker)', () => {
    const out = pickComplements(POOL[8], POOL).map((x) => x.handle)
    expect(out).toEqual(['whey-native-protimuscle', 'creatine-dedicated', 'crunch-bar'])
  })
  it('sous une créatine : protéine, shaker, collation seulement (ni 2ᵉ protéine ni autre créatine)', () => {
    const out = pickComplements(POOL[5], POOL).map((x) => x.handle)
    expect(out).toEqual(['whey-native-protimuscle', 'shaker-skill', 'crunch-bar'])
  })
})

describe('pickComplements, choix varié par fiche', () => {
  const pool = [
    ...['a', 'b', 'c', 'd'].map((x) => p(`creatine-${x}`, 'Créatine')),
    ...['a', 'b', 'c', 'd'].map((x) => p(`shaker-${x}`, 'Accessoires', 'Applied', ['shaker'])),
  ]
  const wheys = Array.from({ length: 12 }, (_, i) => p(`whey-${i}`, 'Protéines'))
  it('toujours dans les 3 meilleures ventes de la famille, et stable pour une même fiche', () => {
    for (const w of wheys) {
      const out = pickComplements(w, pool, 4, 3).map((x) => x.handle)
      expect(out).toHaveLength(2)
      expect(['creatine-a', 'creatine-b', 'creatine-c']).toContain(out[0])
      expect(['shaker-a', 'shaker-b', 'shaker-c']).toContain(out[1])
      expect(pickComplements(w, pool, 4, 3).map((x) => x.handle)).toEqual(out)
    }
  })
  it("d'une fiche à l'autre, les suggestions changent", () => {
    const distincts = new Set(wheys.map((w) => pickComplements(w, pool, 4, 3).map((x) => x.handle).join()))
    expect(distincts.size).toBeGreaterThan(2)
  })
  it('famille plus courte que parmi : pas de trou', () => {
    const out = pickComplements(wheys[0], [p('creatine-seule', 'Créatine')], 4, 3)
    expect(out.map((x) => x.handle)).toEqual(['creatine-seule'])
  })
})

describe('carte cadeau', () => {
  it('jamais dans un bloc automatique, même en stock et bien vendue', () => {
    expect(isAutoPromotable({ vendor: 'BodyStart Nutrition', isGiftCard: true })).toBe(false)
    expect(isAutoPromotable({ vendor: 'BodyStart Nutrition', isGiftCard: false })).toBe(true)
    const carte = { ...p('carte-cadeau', 'Créatine'), isGiftCard: true }
    const out = pickComplements(p('whey', 'Protéines'), [carte, p('creatine', 'Créatine')], 4, 1).map((x) => x.handle)
    expect(out).toEqual(['creatine'])
  })
})

describe('créatine et whey en premier (Gestion, 22/12/2026)', () => {
  const dedicated = (dispo = true) => p(CREATINE_EN_PREMIER, 'Créatine', 'Dedicated', [], dispo)
  const creatines = [p('creatine-per4m', 'Créatine', 'PER4M'), p('creatine-dy', 'Créatine')]
  const fiches = ['whey-native-protimuscle', 'isolate-zero', 'clear-whey', 'native-iso-blend', 'tri-source'].map((h) => p(h, 'Protéines'))

  it('la Dedicated en tête sous chaque whey, isolate, clear et gainer, même si une autre se vend mieux', () => {
    for (const f of [...fiches, p('mutant-mass', 'Protéines', 'Mutant', ['gainer'])]) expect(pickComplements(f, [...creatines, dedicated(), ...POOL], 4, 3)[0].handle).toBe(CREATINE_EN_PREMIER)
  })
  it('épuisée : la créatine suivante en stock', () => {
    expect(pickComplements(fiches[0], [dedicated(false), ...creatines], 4, 3)[0].handle).toBe('creatine-per4m')
  })
  it('sous une créatine : la Whey Native Protimuscle d’abord, même si une autre se vend mieux ; épuisée, une autre whey', () => {
    const native = (dispo = true) => p(WHEY_EN_PREMIER.handle, 'Protéines', 'Nutrimuscle', ['whey'], dispo)
    const clear = p('clear-whey-isolate-500-g', 'Protéines', 'Allnutrition', ['whey'])
    for (const c of ['a', 'b', 'c']) {
      expect(pickComplements(p(c, 'Créatine'), [clear, native()], 4, 3)[0].handle).toBe(WHEY_EN_PREMIER.handle)
      expect(pickComplements(p(c, 'Créatine'), [clear, native(false)], 4, 3)[0].handle).toBe(clear.handle)
    }
  })
  it('sous une créatine : une whey en premier, pas une autre protéine', () => {
    const pool = [p('proteine-oeuf', 'Protéines'), p('iso-french-vegan', 'Protéines', 'PER4M', ['vegan']), p('whey-native-protimuscle', 'Protéines', 'Nutrimuscle', ['whey']), p('shaker', 'Accessoires', 'Skill Nutrition', ['shaker'])]
    for (const c of ['a', 'b', 'c', 'd']) expect(pickComplements(p(c, 'Créatine'), pool, 4, 3)[0].handle).toBe('whey-native-protimuscle')
    expect(pickComplements(p('a', 'Créatine'), pool.slice(0, 2), 4, 3)[0].productType).toBe('Protéines')
  })
})

describe('avec un collagène (Gestion, 24/12/2026)', () => {
  const p = (handle: string, productType: string, tags: string[] = [], availableForSale = true) => ({ handle, productType, tags, vendor: 'DY Nutrition', availableForSale })
  const collagene = p('collagen-complex', 'Santé', ['collagene'])
  const pool = [
    p('creatine', 'Créatine'),
    p('cookie', 'Snacks'),
    p('shaker', 'Accessoires', ['shaker']),
    p(AVEC_COLLAGENE[1], 'Santé'),
    p(AVEC_COLLAGENE[0], 'Santé'),
  ]
  it('vitamine C et oméga 3 d’abord, jamais de créatine ni de cookie', () => {
    expect(pickComplements(collagene, pool).map((x) => x.handle)).toEqual([...AVEC_COLLAGENE, 'shaker'])
  })
  it('épuisé : retiré ; les deux épuisés : règle habituelle ; un autre produit santé ne change pas', () => {
    const sans = (h: string[]) => pool.map((x) => (h.includes(x.handle) ? { ...x, availableForSale: false } : x))
    expect(pickComplements(collagene, sans([AVEC_COLLAGENE[0]])).map((x) => x.handle)).toEqual([AVEC_COLLAGENE[1], 'shaker'])
    expect(pickComplements(collagene, sans(AVEC_COLLAGENE)).map((x) => x.handle)).toContain('cookie')
    expect(pickComplements(p('zinc', 'Santé'), pool).map((x) => x.handle)).toContain('creatine')
  })
})
