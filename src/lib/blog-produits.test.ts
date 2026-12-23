import { describe, expect, it, vi } from 'vitest'
import { BLOG_ARTICLES } from '@/content/blog'
import type { ArticleBlock } from './blog'
import { handlesCites, lireEtats, resoudreProduits, texteSimple, type EtatProduit, type Etats } from './blog-produits'

const m = vi.hoisted(() => ({ lire: vi.fn() }))
vi.mock('@/lib/shopify', () => ({ getProductByHandle: m.lire }))

const guide = (slug: string) => BLOG_ARTICLES.find((a) => a.slug === slug)!
const GAINER = guide('gainer-prise-de-masse-comment-choisir')
const RIZ = guide('creme-de-riz-musculation')
const ISOLATE = guide('whey-ou-isolate-quelle-difference')
const pot = (...formats: [number | null, number][]): EtatProduit => ({ formats: formats.map(([grammes, prix]) => ({ grammes, prix })) })
const espace = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ')
const lignes = (blocs: ArticleBlock[]) => blocs.flatMap((b) => (b.type === 'table' ? b.rows.map((r) => r.map(espace)) : []))
const section = (a: typeof GAINER, h2: RegExp, etats: Etats) => resoudreProduits(a, etats).sections.find((s) => h2.test(s.h2))!.blocks
const tout = (a: typeof GAINER, etats: Etats) => espace(JSON.stringify(resoudreProduits(a, etats)))

// Prix Shopify du 22/12/2026 et chiffres de contrôle de Digital.
const G: Etats = { 'metabolic-mass-gainer-6-kg': pot([6000, 79.9]), 'game-changer-mass-gainer-3-kg': pot([3000, 49.9]), 'mutant-mass': pot([2270, 38.9], [6800, 84.9]) }
const Z: Etats = { 'creme-de-riz-bio': pot([null, 25.9]), 'cream-of-rice-creme-de-riz-2-kg': pot([2000, 26.9]), 'cream-of-rice-per4m-creme-de-riz-2-kg': pot([2000, 26.9]) }

describe('comparatifs calculés', () => {
  it('sans quantité de référence : prix par dose seulement, sans dernière colonne', () => {
    const etats: Etats = { 'liquid-l-carnitine-xl-1-litre': pot([null, 34.9]), 'l-carnitine-1500-120-gelules': pot([null, 27.9]), 'pack-seche-parfaite': pot([null, 87.9]) }
    expect(lignes(section(guide('l-carnitine-liquide-ou-gelules'), /Liquide ou gélules/, etats)).slice(-2).map((r) => r.slice(1))).toEqual([
      ['1 litre', '34,90 €', '50', '0,70 €'],
      ['120 gélules', '27,90 €', '60', '0,47 €'],
    ])
  })
  it('gainers : les chiffres de contrôle de Digital, un format par ligne', () => {
    expect(lignes(section(GAINER, /comparés/, G)).map((r) => r.slice(1))).toEqual([
      ['6 kg', '79,90 €', '40', '2,00 €', '3,37 €'],
      ['3 kg', '49,90 €', '20', '2,50 €', '4,17 €'],
      ['6,8 kg', '84,90 €', '24', '3,50 €', '3,18 €'],
      ['2,27 kg', '38,90 €', '8', '4,80 €', '4,36 €'],
    ])
  })
  it('crèmes de riz : idem, avec la portion', () => {
    expect(lignes(section(RIZ, /comparées/, Z)).map((r) => r.slice(1))).toEqual([
      ['1,7 kg', '25,90 €', '40 g', '42', '0,62 €', '0,63 €'],
      ['2 kg', '26,90 €', '25 g', '80', '0,34 €', '0,52 €'],
      ['2 kg', '26,90 €', '30 g', '66', '0,41 €', '0,53 €'],
    ])
  })
  it('format épuisé masqué ; produit épuisé « en rupture » sans prix ; retiré du site : pas de ligne', () => {
    const l = lignes(section(GAINER, /comparés/, { ...G, 'mutant-mass': pot([2270, 38.9]), 'metabolic-mass-gainer-6-kg': pot(), 'game-changer-mass-gainer-3-kg': 'absent' }))
    expect(l).toEqual([
      ['[Metabolic Mass](/products/metabolic-mass-gainer-6-kg)', '6 kg', 'en rupture', '', '', ''],
      ['[Mutant Mass](/products/mutant-mass)', '2,27 kg', '38,90 €', '8', '4,80 €', '4,36 €'],
    ])
  })
})

describe('phrases qui dépendent des prix ou du stock', () => {
  it('« le moins cher » : là quand c’est vrai, partie quand ça ne l’est plus', () => {
    expect(tout(GAINER, G)).toMatch(/C'est aussi le moins cher pour 1 000 kcal en 6,8 kg/)
    expect(tout(GAINER, G)).toMatch(/meilleur prix par dose/)
    const cher = { ...G, 'mutant-mass': pot([2270, 38.9]), 'metabolic-mass-gainer-6-kg': pot([6000, 120]) }
    expect(tout(GAINER, cher)).not.toMatch(/le moins cher pour 1 000|meilleur prix par dose/)
    expect(tout(RIZ, Z)).toMatch(/prix le plus bas pour tes glucides/)
    expect(tout(RIZ, { ...Z, 'creme-de-riz-bio': pot([null, 15]) })).not.toMatch(/prix le plus bas/)
  })
  it('Shopify muet : ni prix, ni phrase qui en dépend', () => {
    const muet = Object.fromEntries(Object.keys(G).map((h) => [h, 'inconnu' as const]))
    expect(tout(GAINER, muet)).not.toMatch(/€|moins cher pour 1|meilleur prix/)
    expect(lignes(section(GAINER, /comparés/, muet))[0]).toContain('prix sur la fiche')
  })
  it('ShadoWhey Isolate : la ligne et la note disent la rupture, puis plus rien au retour', () => {
    const h = 'shadowhey-isolate-whey-isolate-2-kg'
    expect(tout(ISOLATE, { [h]: pot() })).toMatch(/isolate-2-kg\), en rupture.*laisse ton e-mail/)
    expect(tout(ISOLATE, { [h]: pot([2000, 84.9]) })).not.toMatch(/en rupture|laisse ton e-mail/)
    expect(tout(ISOLATE, { [h]: 'absent' })).not.toContain(`/products/${h}`)
  })
  it('aucune condition ne reste dans un guide, quel que soit l’état', () => {
    for (const a of BLOG_ARTICLES) for (const e of [pot(), pot([1000, 10]), 'inconnu', 'absent'] as EtatProduit[]) {
      const rendu = JSON.stringify(resoudreProduits(a, Object.fromEntries(handlesCites(a).map((h) => [h, e]))))
      expect(rendu, a.slug).not.toMatch(/\{\{(?!prix:)|comparatif/)
    }
  })
})

it('lecture Shopify : un prix par format en stock, le plus bas ; absent ; en panne', async () => {
  const v = (poids: string, amount: string, availableForSale = true) => ({ id: poids + amount, availableForSale, price: { amount }, selectedOptions: [{ name: 'Poids', value: poids }] })
  m.lire.mockImplementation(async (h: string) => {
    if (h === 'panne') throw new Error('502')
    return h === 'absent' ? null : { title: 'Mutant Mass', variants: { nodes: [v('2.27kg', '38.9'), v('2.27kg', '36.9'), v('6.8kg', '84.9', false)] } }
  })
  expect(await lireEtats(['mutant-mass', 'absent', 'panne'])).toEqual({ 'mutant-mass': pot([2270, 36.9]), absent: 'absent', panne: 'inconnu' })
})

it('JSON-LD : les mots de l’écran, sans gras ni lien', () => {
  expect(texteSimple('**Voir** [Whey française](/blog/x).')).toBe('Voir Whey française.')
})

describe('allégations de santé refusées (règlement 1924/2006, relecture du 23/12/2026)', () => {
  it('L-carnitine : rien sur son rôle dans le corps, ni antidopage garanti', () => {
    const t = JSON.stringify(guide('l-carnitine-liquide-ou-gelules'))
    expect(t).not.toMatch(/mitochondr|transport des graisses|toute seule|antidopage|brûle les|méfie-toi|maximum retenu|chaque lot|substances interdites/i)
  })
  it('clear whey : rien sur la récupération ni sur un effet de la leucine', () => {
    const t = JSON.stringify(guide('clear-whey-c-est-quoi'))
    expect(t).not.toMatch(/récupération|leucine, l'acide|efficace/i)
  })
})
