import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { compteFetch, shopifyFetch, updateCartBuyerIdentity } = vi.hoisted(() => ({ compteFetch: vi.fn(), shopifyFetch: vi.fn(), updateCartBuyerIdentity: vi.fn() }))
vi.mock('./compte-shopify', () => ({ compteFetch }))
vi.mock('@/lib/shopify/client', () => ({ shopifyFetch }))
vi.mock('@/lib/shopify', () => ({ updateCartBuyerIdentity }))

import { adresseDuPanier, detacherPanier, preremplirPanier } from './preremplir'

const adresse = { firstName: 'Camille', lastName: 'Essai', company: null, address1: '8 Rue du Pont des Landes', address2: null, city: 'Coignières', zip: '78310', countryCode: 'FR', phoneNumber: null }
const client = (plus = {}) => ({ firstName: 'Camille', lastName: 'Essai', emailAddress: { emailAddress: 'camille@example.com' }, phoneNumber: { phoneNumber: '+33612345678' }, defaultAddress: adresse, ...plus })
const panier = { id: 'gid://shopify/Cart/1' }
const fait = { cartDeliveryAddressesReplace: { userErrors: [] }, cartBuyerIdentityUpdate: { cart: panier, userErrors: [] } }
const service = vi.fn()
const envoye = (n = 0) => shopifyFetch.mock.calls[n][1]
const position = { latitude: 48.747, longitude: 1.921, countryCode: 'FR' }

beforeEach(() => {
  compteFetch.mockResolvedValue({ customer: client() })
  shopifyFetch.mockResolvedValue(fait)
  updateCartBuyerIdentity.mockResolvedValue(panier)
  service.mockResolvedValue({ ok: true, json: async () => ({ features: [{ geometry: { coordinates: [1.921, 48.747] } }] }) })
  vi.stubGlobal('fetch', service)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  ;[compteFetch, shopifyFetch, updateCartBuyerIdentity, service].forEach((f) => f.mockReset())
})

describe('paiement prérempli du client connecté', () => {
  it('compte, adresse par défaut avec le téléphone du compte, relais autour de chez lui', async () => {
    expect(await preremplirPanier('jeton', panier.id, 'PICKUP_POINT')).toBe(panier)
    expect(envoye()).toEqual({
      cartId: panier.id,
      adresses: [
        {
          selected: true,
          oneTimeUse: true,
          address: { deliveryAddress: { firstName: 'Camille', lastName: 'Essai', address1: '8 Rue du Pont des Landes', zip: '78310', city: 'Coignières', countryCode: 'FR', phone: '+33612345678' } },
        },
      ],
      buyerIdentity: { customerAccessToken: 'jeton', email: 'camille@example.com', preferences: { delivery: { deliveryMethod: ['PICKUP_POINT'], coordinates: position } } },
    })
  })

  it('le service public ne reçoit que le code postal et la ville', async () => {
    await preremplirPanier('jeton', panier.id, 'PICKUP_POINT')
    const url = decodeURIComponent(String(service.mock.calls[0][0])).replace(/\+/g, ' ')
    expect(url).toContain('q=78310 Coignières')
    expect(url).not.toMatch(/Pont|Camille|Essai|example|0?612345678/)
  })

  it('retrait coché, ou onglet non demandé : aucune position cherchée', async () => {
    await preremplirPanier('jeton', panier.id, 'PICK_UP')
    await preremplirPanier('jeton', panier.id)
    expect(service).not.toHaveBeenCalled()
    expect(envoye(0).buyerIdentity.preferences).toEqual({ delivery: { deliveryMethod: ['PICK_UP'] } })
    expect(envoye(1).buyerIdentity.preferences).toBeUndefined()
  })

  it('position introuvable : « Expédier », l’adresse reste remplie', async () => {
    for (const panne of [() => Promise.reject(new Error('panne')), async () => ({ ok: false }), async () => ({ ok: true, json: async () => ({ features: [] }) })]) {
      service.mockImplementation(panne)
      shopifyFetch.mockClear()
      await preremplirPanier('jeton', panier.id, 'PICKUP_POINT')
      expect(envoye().buyerIdentity.preferences).toEqual({ delivery: { deliveryMethod: ['SHIPPING'] } })
      expect(envoye().adresses).toHaveLength(1)
    }
  })

  it('pas d’adresse, adresse incomplète ou hors de France : aucune adresse posée', async () => {
    for (const defaultAddress of [null, { ...adresse, zip: ' ' }, { ...adresse, countryCode: 'BE' }, { ...adresse, countryCode: 'RE' }]) {
      expect(adresseDuPanier(client({ defaultAddress }))).toBeNull()
      compteFetch.mockResolvedValue({ customer: client({ defaultAddress }) })
      shopifyFetch.mockClear()
      await preremplirPanier('jeton', panier.id, 'PICKUP_POINT')
      expect(envoye().adresses).toEqual([])
      expect(envoye().buyerIdentity.preferences).toEqual({ delivery: { deliveryMethod: ['SHIPPING'] } })
    }
  })

  it('panier refusé : le compte seul, comme avant ; rien de l’adresse dans le journal', async () => {
    shopifyFetch.mockRejectedValueOnce(new Error('refus'))
    expect(await preremplirPanier('jeton', panier.id, 'PICKUP_POINT')).toBe(panier)
    expect(updateCartBuyerIdentity).toHaveBeenCalledWith(panier.id, { customerAccessToken: 'jeton', email: 'camille@example.com', preferences: { delivery: { deliveryMethod: ['SHIPPING'] } } })

    shopifyFetch.mockResolvedValueOnce({ ...fait, cartDeliveryAddressesReplace: { userErrors: [{ code: 'INVALID' }] } })
    await preremplirPanier('jeton', panier.id, 'PICK_UP')
    expect(vi.mocked(console.warn).mock.calls.flat().join(' ')).not.toMatch(/Pont|Coignières|78310|Camille|612345678/)
  })

  it('déconnexion : ni compte, ni adresse, ni position', async () => {
    await detacherPanier(panier.id)
    expect(envoye()).toEqual({
      cartId: panier.id,
      adresses: [],
      buyerIdentity: { customerAccessToken: null, email: null, preferences: { delivery: { deliveryMethod: ['SHIPPING'], coordinates: null } } },
    })
  })
})
