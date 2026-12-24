import { existsSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { BLOG_ARTICLES } from './blog'
import { texteSelonStock, type EtatProduit } from '@/lib/blog-produits'
import { ordonnerMarque, pageDeMarque, PAGES_MARQUES } from './marques'

vi.mock('@/lib/shopify', () => ({ getSitemapProducts: async () => [] }))
import sitemap from '@/app/sitemap'

describe('pages de marque', () => {
  it('liens des textes : guides en ligne ou pages du site', () => {
    for (const m of PAGES_MARQUES)
      for (const [, href] of JSON.stringify(m).matchAll(/\]\((\/[^)]+)\)/g)) {
        if (href.startsWith('/products/')) continue
        const slug = href.match(/^\/blog\/(.+)$/)?.[1]
        expect(slug ? BLOG_ARTICLES.some((a) => a.slug === slug) : existsSync(`src/app/(nutrition)${href.replace(/[^/]+$/, '[slug]')}/page.tsx`), href).toBe(true)
      }
  })
  it('jamais « revendeur officiel », aucun prix, titre et description à la bonne longueur', () => {
    for (const m of PAGES_MARQUES) {
      expect(JSON.stringify(m)).not.toMatch(/officiel|\d €/i)
      expect(m.metaTitle.length).toBeLessThanOrEqual(60)
      expect(m.metaDescription.length).toBeLessThanOrEqual(155)
    }
  })
  it('protéines et gainers, EAA, créatine et glutamine, santé, le reste ; ventes gardées dans un groupe', () => {
    const p = (title: string, productType: string, tags: string[] = []) => ({ title, productType, tags })
    const recus = [p('Omega 3', 'Santé'), p('Game Changer', 'Protéines', ['gainer']), p('CLA', 'Brûleur'), p('HIT EAA', 'Acides aminés'), p('Cream of Rice', 'Glucides'), p('The Glutamine', 'Acides aminés'), p('ShadoWhey', 'Protéines'), p('Créatine', 'Créatine')]
    expect(ordonnerMarque(recus).map((x) => x.title)).toEqual(['Game Changer', 'ShadoWhey', 'HIT EAA', 'The Glutamine', 'Créatine', 'Omega 3', 'CLA', 'Cream of Rice'])
  })
  it('ShadoWhey Isolate : la rupture est dite seulement à stock zéro', () => {
    const h = 'shadowhey-isolate-whey-isolate-2-kg'
    const a = PAGES_MARQUES.find((m) => m.slug === 'dy-nutrition')!.faq.find((f) => f.q.includes('Isolate'))!.a
    expect(texteSelonStock(a, { [h]: { formats: [] } })).toMatch(/en rupture : laisse ton e-mail .* on te prévient si elle revient\.$/)
    const autres: EtatProduit[] = [{ formats: [{ grammes: 2000, prix: 84.9 }] }, 'inconnu', 'absent']
    for (const e of autres) expect(texteSelonStock(a, { [h]: e })).toMatch(/sur chaque fiche\.$/)
  })
  it('un produit retrouve sa marque, dans le plan du site aussi', async () => {
    expect([pageDeMarque('DY Nutrition')?.slug, pageDeMarque('per4m')?.slug, pageDeMarque('Mutant'), pageDeMarque(null)]).toEqual(['dy-nutrition', 'per4m', null, null])
    const plan = (await sitemap()).map((e) => e.url)
    for (const m of PAGES_MARQUES) expect(plan.some((u) => u.endsWith(`/marques/${m.slug}`))).toBe(true)
  })
})
