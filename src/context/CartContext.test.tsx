// @vitest-environment jsdom
/**
 * Attributs du panier : cartAttributesUpdate remplace TOUT. La bascule
 * Livraison / Retrait du tiroir effaçait donc source=guide-conseil, objectif
 * et budget (mesure des commandes du guide). setCartAttributes fusionne.
 */
import { createElement } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, waitFor, act } from '@testing-library/react'

const { addCartAddress, selectCartDelivery, updateCartBuyerIdentity, getCart, updateCartAttributes, createCart, addToCart, updateCartLine, removeFromCart, gaAddToCart, toastMock } = vi.hoisted(() => ({
  addCartAddress: vi.fn(),
  selectCartDelivery: vi.fn(),
  updateCartBuyerIdentity: vi.fn(),
  getCart: vi.fn(),
  updateCartAttributes: vi.fn(),
  createCart: vi.fn(),
  addToCart: vi.fn(),
  updateCartLine: vi.fn(),
  removeFromCart: vi.fn(),
  gaAddToCart: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}))
vi.mock('@/lib/shopify', () => ({
  createCart: (...a: unknown[]) => createCart(...a),
  addToCart: (...a: unknown[]) => addToCart(...a),
  updateCartLine: (...a: unknown[]) => updateCartLine(...a),
  removeFromCart: (...a: unknown[]) => removeFromCart(...a),
  getCart: (...a: unknown[]) => getCart(...a),
  updateCartAttributes: (...a: unknown[]) => updateCartAttributes(...a),
  updateCartDiscountCodes: vi.fn(),
  updateCartBuyerIdentity: (...a: unknown[]) => updateCartBuyerIdentity(...a),
  addCartAddress: (...a: unknown[]) => addCartAddress(...a),
  selectCartDelivery: (...a: unknown[]) => selectCartDelivery(...a),
}))
vi.mock('@/context/CustomerContext', () => ({ useCustomer: () => ({ customer: null }) }))
vi.mock('@/lib/shopify/customer', () => ({ getStoredToken: () => null }))
vi.mock('@/lib/toast', () => ({ toast: toastMock }))
vi.mock('@/lib/analytics', () => ({ gaAddToCart: (...a: unknown[]) => gaAddToCart(...a) }))
vi.mock('@/lib/meta-pixel', () => ({ metaAddToCart: vi.fn() }))

import { CartProvider, useCartContext } from './CartContext'
import { RELAY_ATTRIBUTE_KEYS } from '@/lib/mondialRelay'
import { writeConsent } from '@/lib/consent'

const cart = (attributes: { key: string; value: string | null }[]) => ({
  id: 'gid://shopify/Cart/1',
  attributes,
  lines: { nodes: [] },
  totalQuantity: 1,
  cost: { subtotalAmount: { amount: '10', currencyCode: 'EUR' } },
})

let ctx: ReturnType<typeof useCartContext> | null = null
function Probe() {
  ctx = useCartContext()
  return null
}

beforeEach(() => {
  localStorage.setItem('body-start-cart-id', 'gid://shopify/Cart/1')
  getCart.mockReset()
  createCart.mockReset()
  addToCart.mockReset()
  updateCartLine.mockReset()
  removeFromCart.mockReset()
  gaAddToCart.mockReset()
  Object.values(toastMock).forEach((f) => f.mockReset())
  updateCartAttributes.mockReset().mockImplementation(async (_id: string, attrs: { key: string; value: string }[]) => cart(attrs))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  ctx = null
})

describe('cocherLivraison', () => {
  const groupe = (coche: string) => ({
    nodes: [{ id: 'g', selectedDeliveryOption: { handle: coche, title: coche, estimatedCost: { amount: '0', currencyCode: 'EUR' } }, deliveryOptions: [{ handle: 'Domicile – Colissimo', title: 'Domicile – Colissimo' }, { handle: 'Point relais – Mondial Relay', title: 'Point relais – Mondial Relay' }] }],
  })
  beforeEach(() => [addCartAddress, selectCartDelivery, updateCartBuyerIdentity].forEach((f) => f.mockReset()))

  it('pose le choix, garde le reste du panier, puis ne redemande rien', async () => {
    getCart.mockResolvedValue({ ...cart([{ key: '_reception', value: 'point relais' }]), checkoutUrl: 'https://paiement/1' })
    addCartAddress.mockResolvedValue({ ...cart([]), checkoutUrl: 'https://paiement/2', deliveryGroups: groupe('Domicile – Colissimo') })
    selectCartDelivery.mockResolvedValue({ ...cart([]), checkoutUrl: 'https://paiement/3', deliveryGroups: groupe('Point relais – Mondial Relay') })
    render(createElement(CartProvider, null, createElement(Probe)))
    await waitFor(() => expect(ctx?.cart).toBeTruthy())
    let url: string | null | undefined
    await act(async () => {
      url = await ctx?.cocherLivraison('relais')
    })
    expect(url).toBe('https://paiement/3')
    expect(addCartAddress).toHaveBeenCalledWith('gid://shopify/Cart/1', { countryCode: 'FR' })
    expect(selectCartDelivery).toHaveBeenCalledWith('gid://shopify/Cart/1', [{ deliveryGroupId: 'g', deliveryOptionHandle: 'Point relais – Mondial Relay' }])
    // Réponse de Shopify d'avant un autre changement : les attributs affichés ne reculent pas.
    expect(ctx?.cart?.attributes).toEqual([{ key: '_reception', value: 'point relais' }])
    await act(async () => void (await ctx?.cocherLivraison('relais')))
    expect(addCartAddress).toHaveBeenCalledTimes(1)
    expect(selectCartDelivery).toHaveBeenCalledTimes(1)
  })

  it('quantité changée juste avant : le choix est reposé sur le nouveau tarif', async () => {
    getCart.mockResolvedValue({ ...cart([]), checkoutUrl: 'https://paiement/1', deliveryGroups: groupe('Point relais – Mondial Relay') })
    updateCartLine.mockResolvedValue({ cart: { ...cart([]), checkoutUrl: 'https://paiement/2', deliveryGroups: groupe('Domicile – Colissimo') }, userErrors: [] })
    selectCartDelivery.mockResolvedValue({ ...cart([]), checkoutUrl: 'https://paiement/3', deliveryGroups: groupe('Point relais – Mondial Relay') })
    render(createElement(CartProvider, null, createElement(Probe)))
    await waitFor(() => expect(ctx?.cart).toBeTruthy())
    await act(async () => {
      void ctx?.updateItem('l', 3)
      await ctx?.cocherLivraison('relais')
    })
    expect(selectCartDelivery).toHaveBeenCalledTimes(1)
  })

  it('Shopify muet : la file du panier repart après quelques secondes', async () => {
    getCart.mockResolvedValue({ ...cart([]), checkoutUrl: 'https://paiement/1' })
    addCartAddress.mockReturnValue(new Promise(() => {}))
    render(createElement(CartProvider, null, createElement(Probe)))
    await waitFor(() => expect(ctx?.cart).toBeTruthy())
    vi.useFakeTimers()
    try {
      const essai = expect(ctx?.cocherLivraison('domicile')).rejects.toThrow('ne répond pas')
      const file = ctx?.flushCartUpdates()
      await vi.advanceTimersByTimeAsync(4100)
      await essai
      await file
    } finally {
      vi.useRealTimers()
    }
  })

  it('Shopify en panne : lève, le panier ne change pas', async () => {
    getCart.mockResolvedValue({ ...cart([]), checkoutUrl: 'https://paiement/1' })
    addCartAddress.mockRejectedValue(new Error('panne'))
    render(createElement(CartProvider, null, createElement(Probe)))
    await waitFor(() => expect(ctx?.cart).toBeTruthy())
    await act(async () => {
      await expect(ctx?.cocherLivraison('domicile')).rejects.toThrow('panne')
    })
    expect(ctx?.cart?.checkoutUrl).toBe('https://paiement/1')
  })
})

describe('setCartAttributes', () => {
  it('fusionne : garde la source du guide, remplace le mode de retrait, retire le point relais', async () => {
    getCart.mockResolvedValue(
      cart([
        { key: 'source', value: 'guide-conseil' },
        { key: 'objectif', value: 'muscle' },
        { key: '__click_and_collect', value: 'false' },
        { key: RELAY_ATTRIBUTE_KEYS[0], value: '12345' },
        { key: RELAY_ATTRIBUTE_KEYS[1], value: 'Relais, 1 rue X' },
      ])
    )
    render(createElement(CartProvider, null, createElement(Probe)))
    await waitFor(() => expect(ctx?.cart?.id).toBe('gid://shopify/Cart/1'))

    await act(() =>
      ctx!.setCartAttributes(
        [
          { key: '__click_and_collect', value: 'true' },
          { key: 'pickup_location_id', value: 'gid://shopify/Location/119350657366' },
        ],
        { remove: RELAY_ATTRIBUTE_KEYS }
      )
    )

    expect(updateCartAttributes).toHaveBeenCalledTimes(1)
    expect(updateCartAttributes.mock.calls[0][1]).toEqual([
      { key: 'source', value: 'guide-conseil' },
      { key: 'objectif', value: 'muscle' },
      { key: '__click_and_collect', value: 'true' },
      { key: 'pickup_location_id', value: 'gid://shopify/Location/119350657366' },
    ])
  })
})

describe('origine de la visite', () => {
  const choisir = (analytics: boolean) => writeConsent({ necessary: true, analytics, marketing: false })
  const cles = (i: number) => updateCartAttributes.mock.calls[i][1].map((x: { key: string }) => x.key)

  it('jointe quand l’accord arrive, retirée quand il est retiré ; un choix de retrait fait au même moment reste', async () => {
    getCart.mockResolvedValue(cart([{ key: 'source', value: 'guide-conseil' }]))
    render(createElement(CartProvider, null, createElement(Probe)))
    await waitFor(() => expect(ctx?.cart?.id).toBe('gid://shopify/Cart/1'))
    expect(updateCartAttributes).not.toHaveBeenCalled()

    await act(async () => {
      choisir(true)
      await ctx!.setCartAttributes([{ key: '__click_and_collect', value: 'true' }])
    })
    expect(cles(0)).toEqual(['source', '_origine', '_arrivee'])
    expect(cles(1)).toEqual(['source', '_origine', '_arrivee', '__click_and_collect'])

    await act(async () => choisir(false))
    await waitFor(() => expect(updateCartAttributes).toHaveBeenCalledTimes(3))
    expect(cles(2)).toEqual(['source', '__click_and_collect'])
    expect(localStorage.getItem('bs-origine')).toBeNull()
  })

  it('en échec : panier intact, rien d’affiché au client', async () => {
    getCart.mockResolvedValue(cart([]))
    updateCartAttributes.mockRejectedValue(new TypeError('Failed to fetch'))
    render(createElement(CartProvider, null, createElement(Probe)))
    await waitFor(() => expect(ctx?.cart?.id).toBe('gid://shopify/Cart/1'))
    await act(async () => choisir(true))
    expect(ctx?.cart?.id).toBe('gid://shopify/Cart/1')
    expect(toastMock.error).not.toHaveBeenCalled()
  })
})

const V = 'gid://shopify/ProductVariant/9'
const avecLignes = (id: string, lignes: [string, number][]) => ({
  ...cart([]),
  id,
  lines: {
    nodes: lignes.map(([m, quantity], i) => ({
      id: `gid://shopify/CartLine/${i}`,
      quantity,
      merchandise: { id: m, title: 'Default Title', product: { handle: 'p', title: 'P' }, price: { amount: '10', currencyCode: 'EUR' } },
    })),
  },
})

describe('addItem : on ne perd jamais le panier du client', () => {
  it('erreur réseau sur cartLinesAdd : panier et identifiant intacts, aucun « ajouté », message clair', async () => {
    getCart.mockResolvedValue(avecLignes('gid://shopify/Cart/1', [['gid://shopify/ProductVariant/1', 1]]))
    addToCart.mockRejectedValue(new TypeError('Failed to fetch'))
    render(createElement(CartProvider, null, createElement(Probe)))
    await waitFor(() => expect(ctx?.cart?.id).toBe('gid://shopify/Cart/1'))

    let ok: boolean | undefined
    await act(async () => {
      ok = await ctx!.addItem(V, 1)
    })
    expect(ok).toBe(false)
    expect(createCart).not.toHaveBeenCalled()
    expect(localStorage.getItem('body-start-cart-id')).toBe('gid://shopify/Cart/1')
    expect(ctx!.cart?.lines.nodes).toHaveLength(1)
    expect(toastMock.success).not.toHaveBeenCalled()
    expect(toastMock.error).toHaveBeenCalledWith("L'ajout n'a pas marché. Ton panier est intact, réessaie.", expect.anything())
  })

  it('chargement initial en échec : l\'identifiant est gardé et réutilisé au clic suivant', async () => {
    getCart.mockRejectedValue(new Error('Shopify GraphQL HTTP 503'))
    addToCart.mockResolvedValue({
      cart: avecLignes('gid://shopify/Cart/1', [['gid://shopify/ProductVariant/1', 1], [V, 1]]),
      userErrors: [],
      warnings: [],
    })
    render(createElement(CartProvider, null, createElement(Probe)))
    await waitFor(() => expect(getCart).toHaveBeenCalled())
    expect(localStorage.getItem('body-start-cart-id')).toBe('gid://shopify/Cart/1')
    await act(async () => {
      await ctx!.addItem(V, 1)
    })
    expect(addToCart).toHaveBeenCalledWith('gid://shopify/Cart/1', [{ merchandiseId: V, quantity: 1 }])
    expect(createCart).not.toHaveBeenCalled()
    expect(ctx!.cart?.lines.nodes).toHaveLength(2)
  })

  it('Shopify dit que le panier n\'existe plus : nouveau panier, et on le dit', async () => {
    getCart.mockResolvedValue(avecLignes('gid://shopify/Cart/1', [['gid://shopify/ProductVariant/1', 1]]))
    addToCart.mockResolvedValue({
      cart: null,
      userErrors: [{ code: 'INVALID', field: ['cartId'], message: "Le panier spécifié n'existe pas." }],
      warnings: [],
    })
    createCart.mockResolvedValue({ cart: avecLignes('gid://shopify/Cart/2', [[V, 1]]), userErrors: [], warnings: [] })
    render(createElement(CartProvider, null, createElement(Probe)))
    await waitFor(() => expect(ctx?.cart?.id).toBe('gid://shopify/Cart/1'))
    let ok: boolean | undefined
    await act(async () => {
      ok = await ctx!.addItem(V, 1)
    })
    expect(ok).toBe(true)
    expect(localStorage.getItem('body-start-cart-id')).toBe('gid://shopify/Cart/2')
    expect(toastMock.success).toHaveBeenCalledWith(
      'Ton ancien panier avait expiré. On en a ouvert un nouveau avec cet article.',
      expect.anything()
    )
  })

  it('userErrors (article refusé) : false, pas de « ajouté », panier inchangé', async () => {
    getCart.mockResolvedValue(avecLignes('gid://shopify/Cart/1', [['gid://shopify/ProductVariant/1', 1]]))
    addToCart.mockResolvedValue({
      cart: avecLignes('gid://shopify/Cart/1', [['gid://shopify/ProductVariant/1', 1]]),
      userErrors: [{ code: 'MERCHANDISE_NOT_APPLICABLE', field: ['lines', '0', 'merchandiseId'], message: 'x' }],
      warnings: [],
    })
    render(createElement(CartProvider, null, createElement(Probe)))
    await waitFor(() => expect(ctx?.cart?.id).toBe('gid://shopify/Cart/1'))
    let ok: boolean | undefined
    await act(async () => {
      ok = await ctx!.addItem(V, 1)
    })
    expect(ok).toBe(false)
    expect(createCart).not.toHaveBeenCalled()
    expect(toastMock.success).not.toHaveBeenCalled()
    expect(toastMock.error).toHaveBeenCalledWith("Cet article n'est plus disponible à la vente.", expect.anything())
  })
})

describe('carte cadeau : une seule par commande', () => {
  const C25 = 'gid://shopify/ProductVariant/25'
  const C100 = 'gid://shopify/ProductVariant/100'
  type Ligne = { id: string; m: string; prix: string; quantity?: number; carte?: boolean }
  const panier = (lignes: Ligne[]) => ({
    ...cart([]),
    lines: {
      nodes: lignes.map((l) => ({
        id: l.id,
        quantity: l.quantity ?? 1,
        merchandise: {
          id: l.m,
          title: l.prix,
          product: { id: 'p', handle: 'p', title: 'P', isGiftCard: l.carte ?? true },
          price: { amount: l.prix, currencyCode: 'EUR' },
        },
      })),
    },
  })
  const ouvrir = async (initial: unknown) => {
    getCart.mockResolvedValue(initial)
    render(createElement(CartProvider, null, createElement(Probe)))
    await waitFor(() => expect(ctx?.cart?.id).toBe('gid://shopify/Cart/1'))
  }
  const ajouter = async (id: string) => {
    let ok: boolean | undefined
    await act(async () => {
      ok = await ctx!.addItem(id, 1)
    })
    return ok
  }

  it('un autre montant remplace la carte du panier, et on le dit', async () => {
    await ouvrir(panier([{ id: 'L1', m: C100, prix: '100' }]))
    addToCart.mockResolvedValue({
      cart: panier([{ id: 'L1', m: C100, prix: '100' }, { id: 'L2', m: C25, prix: '25' }]),
      userErrors: [],
      warnings: [],
    })
    removeFromCart.mockResolvedValue(panier([{ id: 'L2', m: C25, prix: '25' }]))
    expect(await ajouter(C25)).toBe(true)
    expect(removeFromCart).toHaveBeenCalledWith('gid://shopify/Cart/1', ['L1'])
    expect(updateCartLine).not.toHaveBeenCalled()
    expect(ctx!.cart?.lines.nodes.map((l) => l.merchandise.id)).toEqual([C25])
    expect(toastMock.info).toHaveBeenCalledWith(
      'Une seule carte cadeau par commande\u00a0: la nouvelle remplace l’ancienne.',
      expect.anything()
    )
  })

  it('la même carte ajoutée deux fois reste à 1, sans nouvel ajout compté', async () => {
    await ouvrir(panier([{ id: 'L1', m: C25, prix: '25' }]))
    addToCart.mockResolvedValue({ cart: panier([{ id: 'L1', m: C25, prix: '25', quantity: 2 }]), userErrors: [], warnings: [] })
    updateCartLine.mockResolvedValue({ cart: panier([{ id: 'L1', m: C25, prix: '25' }]), userErrors: [] })
    expect(await ajouter(C25)).toBe(true)
    expect(updateCartLine).toHaveBeenCalledWith('gid://shopify/Cart/1', [{ id: 'L1', quantity: 1 }])
    expect(ctx!.cart?.lines.nodes[0].quantity).toBe(1)
    expect(gaAddToCart).not.toHaveBeenCalled()
    expect(toastMock.info).toHaveBeenCalledWith(
      'Cette carte cadeau est déjà dans ton panier (une seule par commande).',
      expect.anything()
    )
  })

  it('un produit ajouté à côté de la carte : rien n’est retiré', async () => {
    await ouvrir(panier([{ id: 'L1', m: C25, prix: '25' }]))
    addToCart.mockResolvedValue({
      cart: panier([{ id: 'L1', m: C25, prix: '25' }, { id: 'L2', m: V, prix: '30', carte: false }]),
      userErrors: [],
      warnings: [],
    })
    expect(await ajouter(V)).toBe(true)
    expect(removeFromCart).not.toHaveBeenCalled()
    expect(updateCartLine).not.toHaveBeenCalled()
    expect(ctx!.cart?.lines.nodes).toHaveLength(2)
    expect(gaAddToCart).toHaveBeenCalledTimes(1)
  })

  it('retrait en échec : le panier de Shopify est gardé tel quel, rien n’est annoncé comme remplacé', async () => {
    await ouvrir(panier([{ id: 'L1', m: C100, prix: '100' }]))
    addToCart.mockResolvedValue({
      cart: panier([{ id: 'L1', m: C100, prix: '100' }, { id: 'L2', m: C25, prix: '25' }]),
      userErrors: [],
      warnings: [],
    })
    removeFromCart.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await ajouter(C25)).toBe(true)
    expect(ctx!.cart?.lines.nodes).toHaveLength(2)
    expect(toastMock.info).not.toHaveBeenCalled()
  })

  it('deux cartes déjà là à l’ouverture (autre onglet) : la plus chère est gardée', async () => {
    removeFromCart.mockResolvedValue(panier([{ id: 'L1', m: C100, prix: '100' }]))
    await ouvrir(panier([{ id: 'L1', m: C100, prix: '100' }, { id: 'L2', m: C25, prix: '25' }]))
    await waitFor(() => expect(ctx!.cart?.lines.nodes).toHaveLength(1))
    expect(removeFromCart).toHaveBeenCalledWith('gid://shopify/Cart/1', ['L2'])
  })
})
