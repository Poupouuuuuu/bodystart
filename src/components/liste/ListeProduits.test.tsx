/**
 * Rendu serveur des listes : la vraie grille est dans le HTML, hors de toute
 * frontière <Suspense> (sinon elle reste cachée tant que le JS n'a pas tourné,
 * et part deux fois dans la page).
 */
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, it, expect, vi } from 'vitest'
import type { ShopifyProduct } from '@/lib/shopify/types'

vi.mock('next/navigation', () => ({
  usePathname: () => '/products',
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/hooks/useCart', () => ({ useCart: () => ({ addItem: vi.fn(async () => true) }) }))
vi.mock('next/image', () => ({
  default: (props: { src: string; alt: string }) => createElement('img', { src: props.src, alt: props.alt }),
}))
vi.mock('next/link', () => ({
  default: ({ children, ...props }: { href: string; style?: object; children: React.ReactNode }) =>
    createElement('a', { href: props.href, style: props.style }, children),
}))

import ListeProduits from './ListeProduits'
import TeteListe from './TeteListe'

const product = (i: number): ShopifyProduct => ({
  id: `gid://shopify/Product/${i}`,
  handle: `produit-${i}`,
  title: `Produit ${i}`,
  tags: [],
  vendor: 'Marque',
  productType: 'Protéines',
  availableForSale: true,
  featuredImage: { url: `https://cdn.shopify.com/p${i}.png`, altText: `Produit ${i}`, width: 800, height: 800 },
  variants: {
    nodes: [
      {
        id: `gid://shopify/ProductVariant/${i}`,
        title: 'Default Title',
        availableForSale: true,
        quantityAvailable: 10,
        price: { amount: '29.9', currencyCode: 'EUR' },
        compareAtPrice: null,
        selectedOptions: [],
      },
    ],
  },
  priceRange: {
    minVariantPrice: { amount: '29.9', currencyCode: 'EUR' },
    maxVariantPrice: { amount: '29.9', currencyCode: 'EUR' },
  },
})

const produits = Array.from({ length: 20 }, (_, i) => product(i + 1))
const liens = (html: string) => new Set([...html.matchAll(/href="\/products\/(produit-\d+)"/g)].map((m) => m[1]))

describe('ListeProduits : rendu serveur', () => {
  it('« Tous les produits » : 12 cartes, « Voir plus » et liens des pages suivantes', () => {
    const html = renderToString(createElement(ListeProduits, { produits, parPages: true }))
    expect(liens(html).size).toBe(12)
    expect(liens(html).has('produit-1')).toBe(true)
    expect(html).toContain('Voir plus')
    expect(html).toContain('/products/page/2')
    expect(html).not.toContain('<div hidden')
    // La seule frontière ne contient que la lecture de l'adresse, sans rien afficher.
    expect(html.indexOf('/products/produit-1"')).toBeGreaterThan(html.indexOf('<!--/$-->'))
  })
  it('page d’un rayon : tous les produits, sans onglets des autres rayons', () => {
    const creatines = produits.map((p) => ({ ...p, productType: 'Créatine' }))
    const html = renderToString(createElement(ListeProduits, { produits: creatines, rayon: 'creatine' }))
    expect(liens(html).size).toBe(20)
    expect(html).not.toContain('Voir plus')
    expect(html).not.toContain('aria-label="Rayons"')
  })
  it('protéines : les deux tuiles, après 4 et 16 produits', () => {
    const html = renderToString(createElement(ListeProduits, { produits, rayon: 'proteines' }))
    const place = (texte: string) => liens(html.slice(0, html.indexOf(texte))).size
    expect(place('isolate ou gainer')).toBe(4)
    expect(place('Viens le voir en rayon')).toBe(16)
  })
})

describe('TeteListe', () => {
  const texte = (titre: string) =>
    renderToString(createElement(TeteListe, { fil: [{ label: 'Accueil', href: '/' }], titre }))
      .replace(/^.*<h1[^>]*>|<\/h1>.*$/g, '')
      .replace(/<[^>]+>/g, '')
  it('un H1 en deux temps garde son texte, deux-points compris', () => {
    expect(texte('Créatine monohydrate : pure ou aromatisée')).toBe('Créatine monohydrate\u00a0: pure ou aromatisée')
    expect(texte('Tous les produits')).toBe('Tous les produits')
  })
})
