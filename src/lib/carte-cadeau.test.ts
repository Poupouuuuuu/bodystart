import { describe, it, expect } from 'vitest'
import type { ShopifyCart } from '@/lib/shopify/types'
import { contientCarte, estCarteCadeau, panierCarteSeule, planUneCarte, sousTotalHorsCarte } from './carte-cadeau'

const money = (n: number) => ({ amount: n.toFixed(2), currencyCode: 'EUR' })
type L = { id: string; variante?: string; prix: number; qty?: number; carte?: boolean }
function panier(lignes: L[]): ShopifyCart {
  const nodes = lignes.map((l) => ({
    id: l.id,
    quantity: l.qty ?? 1,
    merchandise: {
      id: l.variante ?? `v-${l.prix}`,
      title: 'x',
      price: money(l.prix),
      selectedOptions: [],
      product: { id: 'p', handle: 'p', title: 'P', featuredImage: null, isGiftCard: l.carte ?? false },
    },
    cost: { totalAmount: money(l.prix * (l.qty ?? 1)) },
  }))
  const total = lignes.reduce((s, l) => s + l.prix * (l.qty ?? 1), 0)
  return {
    id: 'c',
    checkoutUrl: '',
    totalQuantity: nodes.length,
    lines: { nodes: nodes as unknown as ShopifyCart['lines']['nodes'] },
    cost: { subtotalAmount: money(total), totalAmount: money(total) },
    discountCodes: [],
    attributes: [],
  } as unknown as ShopifyCart
}

describe('estCarteCadeau', () => {
  it('seulement si Shopify le dit', () => {
    expect(estCarteCadeau({ isGiftCard: true })).toBe(true)
    expect(estCarteCadeau({ isGiftCard: false })).toBe(false)
    expect(estCarteCadeau({ isGiftCard: null })).toBe(false)
    expect(estCarteCadeau({})).toBe(false)
    expect(estCarteCadeau(null)).toBe(false)
  })
})

describe('sousTotalHorsCarte', () => {
  it('retire la carte, garde les produits', () => {
    expect(sousTotalHorsCarte(panier([{ id: 'a', prix: 29.9 }, { id: 'c', prix: 100, carte: true }]))).toBe(29.9)
  })
  it('sans carte : le sous-total de Shopify', () => {
    expect(sousTotalHorsCarte(panier([{ id: 'a', prix: 29.9, qty: 2 }]))).toBe(59.8)
  })
  it('carte seule : 0 ; panier absent : 0', () => {
    expect(sousTotalHorsCarte(panier([{ id: 'c', prix: 50, carte: true }]))).toBe(0)
    expect(sousTotalHorsCarte(null)).toBe(0)
  })
})

describe('panierCarteSeule et contientCarte', () => {
  it('carte seule, mélange, produits seuls, panier vide', () => {
    const seule = panier([{ id: 'c', prix: 50, carte: true }])
    const melange = panier([{ id: 'a', prix: 10 }, { id: 'c', prix: 50, carte: true }])
    const produits = panier([{ id: 'a', prix: 10 }])
    expect([seule, melange, produits, panier([])].map(panierCarteSeule)).toEqual([true, false, false, false])
    expect([seule, melange, produits, panier([])].map(contientCarte)).toEqual([true, true, false, false])
    expect(panierCarteSeule(null)).toBe(false)
  })
})

describe('planUneCarte', () => {
  it('rien à changer : aucune carte, ou une seule en quantité 1', () => {
    expect(planUneCarte(panier([{ id: 'a', prix: 10, qty: 3 }]))).toBeNull()
    expect(planUneCarte(panier([{ id: 'c', prix: 50, carte: true }]))).toBeNull()
  })
  it('la carte que le client vient de choisir remplace l’autre, même moins chère', () => {
    const cart = panier([
      { id: 'c100', variante: 'v100', prix: 100, carte: true },
      { id: 'a', prix: 10 },
      { id: 'c25', variante: 'v25', prix: 25, carte: true },
    ])
    expect(planUneCarte(cart, ['v25'])).toEqual({ retirer: ['c100'], ramenerA1: null })
  })
  it('même carte ajoutée deux fois : ramenée à 1', () => {
    const cart = panier([{ id: 'c50', variante: 'v50', prix: 50, qty: 2, carte: true }])
    expect(planUneCarte(cart, ['v50'])).toEqual({ retirer: [], ramenerA1: 'c50' })
  })
  it('sans choix connu (panier rechargé) : garde la plus chère', () => {
    const cart = panier([
      { id: 'c25', prix: 25, carte: true },
      { id: 'c100', prix: 100, qty: 2, carte: true },
    ])
    expect(planUneCarte(cart)).toEqual({ retirer: ['c25'], ramenerA1: 'c100' })
  })
  it('un produit ajouté ne décide pas de la carte gardée', () => {
    const cart = panier([
      { id: 'a', variante: 'va', prix: 10 },
      { id: 'c25', prix: 25, carte: true },
      { id: 'c50', prix: 50, carte: true },
    ])
    expect(planUneCarte(cart, ['va'])).toEqual({ retirer: ['c25'], ramenerA1: null })
  })
})
