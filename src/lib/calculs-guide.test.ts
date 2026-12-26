import { describe, expect, it } from 'vitest'
import { BLOG_ARTICLES } from '@/content/blog'
import { resoudreProduits } from './blog-produits'
import { calculer, wheySansCaseine, type FicheGuide } from './calculs-guide'

const espace = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ')
const f = (handle: string, title: string, plus: Partial<FicheGuide> & { prix?: number; stock?: boolean } = {}): FicheGuide => ({
  handle,
  title,
  vendor: 'X',
  productType: 'Créatine',
  tags: ['creatine'],
  variantes: [{ prix: plus.prix ?? 30, enStock: plus.stock ?? true, options: [] }],
  ...plus,
})

// Fiches Shopify du 26/12/2026.
const DEDICATED = f('dedicated-nutrition-micronized-creatine-monohydrate', 'Créatine Monohydrate Dedicated - 500 g', {
  prix: 36.9,
  tags: ['monohydrate'],
  composition: 'Créatine monohydrate (100 %).',
  valeurs: "Actif | Par mesure (5 g)\nCréatine monohydrate | 5 000 mg\n100 mesures par pot de 500 g. Mode d'emploi du fabricant : 1 mesure par jour. Données Dedicated Nutrition.",
  format: 'Pot de 500 g (100 mesures de 5 g)',
})
const PER4M = f('creatine-monohydrate-per4m-400-g', 'Créatine Monohydrate PER4M - 400 g', {
  prix: 32.9,
  composition: 'Créatine monohydrate micronisée (100 %).',
  valeurs:
    "Nutriment | Pour 5 g (1 dose) | Pour 100 g\nÉnergie | 0 kcal | 0 kcal\nCréatine monohydrate | 5000 mg | 100 g\nUne dose = 5 g dans de l'eau ou un jus. Phase d'entretien indiquée par le fabricant : 1 dose par jour. 80 doses par pot de 400 g. Sans arôme.",
  format: 'Pot de 400 g (80 doses de 5 g)',
})
const CLEAR = f('clear-pro-creatine', 'Clear Pro Creatine', {
  vendor: 'Eric Favre',
  prix: 29.9,
  composition: "Créatine monohydrate, correcteur d'acidité (acide citrique), arômes naturels, édulcorant (sucralose).",
  valeurs: 'Nutriment | Par dose (3,6 g)\nCréatine monohydrate | 3010 mg\ndont créatine | 2646 mg',
  format: '300 g',
})
const PACK = f('pack-3-creatines-dedicated-3-500-g', 'Pack 3 Créatines Dedicated - 3 × 500 g', { prix: 99.9, productType: 'Pack', tags: ['creatine', 'monohydrate', 'pack'] })
const OSTROVIT = f('creatine-monohydrate-ostrovit-500-g', 'Créatine Monohydrate OstroVit - 500 g', { vendor: 'OstroVit' })
const PREWORKOUT = f('c4', 'C4', { productType: 'Pré-workout' })

const guide = (slug: string) => BLOG_ARTICLES.find((a) => a.slug === slug)!
const rendu = (slug: string, fiches: FicheGuide[]) => {
  const g = guide(slug)
  const a = resoudreProduits(g, {}, calculer(g.calculs!, fiches))
  return { a, texte: espace(JSON.stringify([a.sections, a.faq])) }
}

describe('guide créatine', () => {
  const CREATINE = 'creatine-monohydrate-laquelle-choisir'
  it('tableau : dose de l’étiquette, nombre de doses, prix par dose ; ni OstroVit, ni pré-workout, ni rupture', () => {
    const c = calculer('creatine', [DEDICATED, OSTROVIT, PER4M, PREWORKOUT, { ...CLEAR, variantes: [{ prix: 29.9, enStock: false, options: [] }] }])
    expect(c.tableaux.stock.rows.map((r) => r.map(espace))).toEqual([
      ['[Créatine Monohydrate Dedicated](/products/dedicated-nutrition-micronized-creatine-monohydrate)', '500 g', '5 g', '100', '36,90 €', '0,37 €'],
      ['[Créatine Monohydrate PER4M](/products/creatine-monohydrate-per4m-400-g)', '400 g', '5 g', '80', '32,90 €', '0,41 €'],
    ])
    expect(c.handles).toEqual([DEDICATED.handle, PER4M.handle])
  })
  it('la phrase de Digital, mot pour mot ; une seule créatine : au singulier', () => {
    expect(rendu(CREATINE, [DEDICATED, PER4M]).texte).toContain('5 g par mesure pour nos deux créatines en stock. Regarde la dose du fabricant')
    expect(rendu(CREATINE, [DEDICATED]).texte).toContain('5 g par mesure pour notre créatine en stock.')
  })
  it('une aromatisée revient : plus de « les nôtres sont pures », et chacune sa dose', () => {
    expect(rendu(CREATINE, [DEDICATED, PER4M]).texte).toMatch(/Les nôtres sont des créatines monohydrates pures et micronisées, sans ce label/)
    const avec = rendu(CREATINE, [DEDICATED, CLEAR]).texte
    expect(avec).not.toMatch(/Les nôtres sont/)
    expect(avec).toContain('5 g par mesure pour Créatine Monohydrate Dedicated, 3,01 g par mesure pour Clear Pro Creatine.')
  })
  it('le pack entre dans le tableau à sa publication, avec les doses de ses trois pots', () => {
    const c = calculer('creatine', [DEDICATED, PACK])
    expect(c.tableaux.stock.rows[1].map(espace)).toEqual(['[Pack 3 Créatines Dedicated](/products/pack-3-creatines-dedicated-3-500-g)', '3 × 500 g', '5 g', '300', '99,90 €', '0,33 €'])
    expect(espace(c.textes.doses)).toContain('notre créatine en stock')
  })
  it('rien en stock ou Shopify muet : ni tableau, ni titre vide, ni phrase', () => {
    const { a, texte } = rendu(CREATINE, [])
    expect(a.sections.map((s) => s.h2)).not.toContain('Nos créatines en stock')
    expect(texte).not.toMatch(/\{\{|en stock|Les nôtres|se vend en poudre/)
    expect(texte).toContain('**La quantité par dose** : Regarde la dose du fabricant')
  })
})

describe('guide citrulline', () => {
  const GELULES = f('l-citrulline-1500-gelules', 'L-Citrulline 1500 - Gélules', {
    productType: 'Acides aminés',
    tags: ['citrulline'],
    valeurs: 'Actif | Par portion (2 gélules)\nL-citrulline | 1500 mg',
    format: '120 gélules, 60 portions',
  })
  const ARRETE = f('one-raw-citrulline-dl-malate', 'One Raw Citrulline DL-Malate', { tags: ['arrete', 'citrulline'] })
  it('citrulline par dose ; produit arrêté jamais mis en avant', () => {
    const c = calculer('citrulline', [ARRETE, GELULES])
    expect(c.tableaux.stock.rows.map((r) => r.map(espace))).toEqual([
      ['[L-Citrulline 1500](/products/l-citrulline-1500-gelules)', '120 gélules', '1,5 g de L-citrulline par portion de 2 gélules'],
    ])
    expect(c.handles).toEqual([GELULES.handle])
  })
  it('tout en rupture : le bloc disparaît avec son titre', () => {
    const { a } = rendu('citrulline-malate-ou-l-citrulline', [ARRETE])
    expect(a.sections.map((s) => s.h2)).not.toContain('Citrulline en stock')
  })
})

describe('guide Musclewhey', () => {
  const whey = (handle: string, composition: string | null, tags: string[] = [], vendor = 'X') => f(handle, handle, { productType: 'Protéines', tags: ['whey', ...tags], composition, vendor })
  const parfum = (value: string, enStock: boolean) => ({ prix: 47.9, enStock, options: [{ name: 'Parfum', value }] })
  const ISO: FicheGuide = {
    ...whey('native-iso-blend', 'Saveur Chocolat : isolat de protéines sériques natives du lait (WPI) (47 %), isolat de protéines de lait (MPI) (47 %)', ['isolate']),
    variantes: [parfum('Vanille', false), parfum('Chocolat', true), parfum('Chocolat', true), parfum('Choco-cookie', true)],
  }
  const PROTI = whey('whey-native-protimuscle', 'isolat de protéines de lait (MPI) (58 %)', ['mix', 'caseine'])
  const PER4M_WHEY = whey('whey-protein-per4m-810-g-et-1-8-kg', 'concentré de protéines de lactosérum (lait), concentré de protéines de lait, lait écrémé en poudre')
  const ELEMENT = whey('element-whey-corgenic-1-kg', 'Saveur chocolat : concentré de protéines de lactosérum (lait) (89 %), cacao maigre en poudre')
  const COLLAGENE = whey('clear-fusion', 'Hydrolysat de collagène bovin (58,8 %), isolat de protéine de lactosérum (31,8 %)')

  it('« sans caséine » se lit dans la composition, pas dans les étiquettes', () => {
    const clear = whey('clear-whey-isolate-500-g', 'Isolat de protéines de lactosérum (lait) 93 %', ['clear-whey'])
    expect([ISO, PROTI, PER4M_WHEY, COLLAGENE, clear, whey('sans-composition', null), ELEMENT].map(wheySansCaseine)).toEqual([false, false, false, false, false, false, true])
  })
  it('l’ordre de Gestion, six cartes ; Eric Favre : l’Iso Zero seule', () => {
    const pure = (h: string, marque?: string) => whey(h, 'isolat de protéines de lactosérum (lait)', [], marque)
    const autres = [pure('sub-zero-corgenic-1-kg'), pure('isolate-zero-per4m-whey-isolate'), pure('shadowhey-100-whey-protein-2-kg'), pure('iso-zero-100-whey', 'Eric Favre'), pure('autre-favre', 'Eric Favre')]
    const arret = whey('mutant-whey', 'concentré de protéines de lactosérum (lait)', ['arrete'])
    expect(calculer('musclewhey', [...autres, ELEMENT, arret, PROTI, PER4M_WHEY, ISO]).handles).toEqual([
      'native-iso-blend',
      'whey-native-protimuscle',
      'iso-zero-100-whey',
      'element-whey-corgenic-1-kg',
      'shadowhey-100-whey-protein-2-kg',
      'isolate-zero-per4m-whey-isolate',
    ])
    expect(calculer('musclewhey', autres).handles).toEqual(['iso-zero-100-whey', 'shadowhey-100-whey-protein-2-kg', 'isolate-zero-per4m-whey-isolate', 'sub-zero-corgenic-1-kg'])
  })
  it('saveurs de l’Iso Blend en stock dans la réponse ; aucune : la phrase reste juste', () => {
    const reponse = (fiches: FicheGuide[]) => rendu('musclewhey-par-quoi-la-remplacer', fiches).a.faq[1].a
    expect(reponse([ISO])).toBe('Même marque, en Chocolat et Choco-cookie, avec une texture un peu différente : demande-nous au comptoir.')
    expect(reponse([])).toBe('Même marque, avec une texture un peu différente : demande-nous au comptoir.')
  })
})

describe('les trois guides du 26/12/2026', () => {
  const NOUVEAUX = BLOG_ARTICLES.filter((a) => a.calculs)
  it('titres et descriptions aux bonnes longueurs, aucun OstroVit, aucun prix écrit, aucun lien dans du gras', () => {
    expect(NOUVEAUX).toHaveLength(3)
    for (const a of NOUVEAUX) {
      expect(a.metaTitle.length, a.slug).toBeLessThanOrEqual(60)
      expect(a.metaDescription.length, a.slug).toBeLessThanOrEqual(155)
      const texte = JSON.stringify(a)
      expect(texte, a.slug).not.toMatch(/ostrovit|\d ?€|[—–]/i)
      for (const gras of texte.match(/\*\*[^*]+\*\*/g) ?? []) expect(gras, a.slug).not.toContain('](')
      for (const r of a.related) expect(BLOG_ARTICLES.some((x) => x.slug === r), r).toBe(true)
    }
  })
})
