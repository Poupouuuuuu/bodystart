import { existsSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { BLOG_ARTICLES } from './blog'
import { pageDeMarque, PAGES_MARQUES } from './marques'

vi.mock('@/lib/shopify', () => ({ getSitemapProducts: async () => [] }))
import sitemap from '@/app/sitemap'

describe('pages de marque', () => {
  it('liens des textes : guides en ligne ou pages du site', () => {
    for (const m of PAGES_MARQUES)
      for (const [, href] of JSON.stringify(m).matchAll(/\]\((\/[^)]+)\)/g)) {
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
  it('un produit retrouve sa marque, dans le plan du site aussi', async () => {
    expect([pageDeMarque('DY Nutrition')?.slug, pageDeMarque('per4m')?.slug, pageDeMarque('Mutant'), pageDeMarque(null)]).toEqual(['dy-nutrition', 'per4m', null, null])
    const plan = (await sitemap()).map((e) => e.url)
    for (const m of PAGES_MARQUES) expect(plan.some((u) => u.endsWith(`/marques/${m.slug}`))).toBe(true)
  })
})
