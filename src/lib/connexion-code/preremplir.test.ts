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
const envoye = (n = 0) => shopifyFetch.mock.calls[n][1]

beforeEach(() => {
  compteFetch.mockResolvedValue({ customer: client() })
  shopifyFetch.mockResolvedValue(fait)
  updateCartBuyerIdentity.mockResolvedValue(panier)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  ;[compteFetch, shopifyFetch, updateCartBuyerIdentity].forEach((f) => f.mockReset())
})

describe('paiement prérempli du client connecté', () => {
  it('compte et adresse par défaut, avec le téléphone du compte ; aucun onglet de relais ni position', async () => {
    expect(await preremplirPanier('jeton', panier.id, 'SHIPPING')).toBe(panier)
    expect(envoye()).toEqual({
      cartId: panier.id,
      adresses: [
        {
          selected: true,
          oneTimeUse: true,
          address: { deliveryAddress: { firstName: 'Camille', lastName: 'Essai', address1: '8 Rue du Pont des Landes', zip: '78310', city: 'Coignières', countryCode: 'FR', phone: '+33612345678' } },
        },
      ],
      buyerIdentity: { customerAccessToken: 'jeton', email: 'camille@example.com', preferences: { delivery: { deliveryMethod: ['SHIPPING'], coordinates: null } } },
    })
  })

  it('retrait coché : gardé ; mode non demandé : non touché', async () => {
    await preremplirPanier('jeton', panier.id, 'PICK_UP')
    await preremplirPanier('jeton', panier.id)
    expect(envoye(0).buyerIdentity.preferences.delivery.deliveryMethod).toEqual(['PICK_UP'])
    expect(envoye(1).buyerIdentity.preferences).toBeUndefined()
  })

  it('pas d’adresse, adresse incomplète ou hors de France : aucune adresse posée', async () => {
    for (const defaultAddress of [null, { ...adresse, zip: ' ' }, { ...adresse, countryCode: 'BE' }, { ...adresse, countryCode: 'RE' }]) {
      expect(adresseDuPanier(client({ defaultAddress }))).toBeNull()
      compteFetch.mockResolvedValue({ customer: client({ defaultAddress }) })
      shopifyFetch.mockClear()
      await preremplirPanier('jeton', panier.id, 'SHIPPING')
      expect(envoye().adresses).toEqual([])
      expect(envoye().buyerIdentity.email).toBe('camille@example.com')
    }
  })

  it('panier refusé : le compte seul, comme avant ; rien de l’adresse dans le journal', async () => {
    shopifyFetch.mockRejectedValueOnce(new Error('refus'))
    expect(await preremplirPanier('jeton', panier.id, 'SHIPPING')).toBe(panier)
    expect(updateCartBuyerIdentity).toHaveBeenCalledWith(panier.id, { customerAccessToken: 'jeton', email: 'camille@example.com', preferences: { delivery: { deliveryMethod: ['SHIPPING'] } } })

    shopifyFetch.mockResolvedValueOnce({ ...fait, cartDeliveryAddressesReplace: { userErrors: [{ code: 'INVALID' }] } })
    await preremplirPanier('jeton', panier.id, 'PICK_UP')
    expect(vi.mocked(console.warn).mock.calls.flat().join(' ')).not.toMatch(/Pont|Coignières|78310|Camille|612345678/)
  })

  it('déconnexion : ni compte ni adresse', async () => {
    await detacherPanier(panier.id)
    expect(envoye()).toEqual({
      cartId: panier.id,
      adresses: [],
      buyerIdentity: { customerAccessToken: null, email: null, preferences: { delivery: { deliveryMethod: ['SHIPPING'], coordinates: null } } },
    })
  })
})
