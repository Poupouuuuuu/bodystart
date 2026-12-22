import { describe, expect, it } from 'vitest'
import { detailCommande, payeLigne, statutCommande, suiviCommande } from '@/lib/compte'
import { messageErreurCompte, versAdresseShopify, versCommande, versIdentite, type VarianteAchetee } from './compte-shopify'

const eur = (n: number) => ({ amount: n.toFixed(2), currencyCode: 'EUR' })
type Commande = Parameters<typeof versCommande>[0]
const envoi = (o: Partial<Commande['fulfillments']['nodes'][0]> = {}) => ({
  status: 'SUCCESS', latestShipmentStatus: null, isPickedUp: false, trackingInformation: [{ company: 'Colissimo', number: '6A', url: 'https://suivi.exemple/6A' }], ...o,
})
const commande = (o: Partial<Commande> = {}): Commande => ({
  id: 'gid://shopify/Order/1', number: 1042, processedAt: '2026-12-20T10:00:00Z', cancelledAt: null, financialStatus: 'PAID', fulfillmentStatus: 'FULFILLED',
  requiresShipping: true, totalPrice: eur(76.9), totalRefunded: eur(0), totalShipping: eur(4.9), shippingDiscountAllocations: [], shippingAddress: { city: 'Paris' },
  fulfillments: { nodes: [envoi()] },
  lineItems: { nodes: [{ title: 'Whey', variantTitle: 'Chocolat / 1 kg', variantId: 'v1', quantity: 2, refundableQuantity: 2, price: eur(40), discountAllocations: [{ allocatedAmount: eur(8) }], image: null }] },
  ...o,
})
const variantes = new Map<string, VarianteAchetee>([['v1', { id: 'v1', title: 'Chocolat', availableForSale: true, image: null, price: eur(45), product: { handle: 'whey' } }]])
const jour = new Date('2026-12-22T10:00:00Z')

describe('commande lue avec la connexion par code', () => {
  it('montant payé : prix de l’achat, quantité et remises, au centime', () => {
    const c = versCommande(commande(), variantes)
    expect(payeLigne(c.lineItems.nodes[0])).toBe(7200)
    expect(detailCommande(c).map((l) => l.cents)).toEqual([8000, -800, 490, 7690])
  })

  it('expédiée puis livrée', () => {
    const partie = versCommande(commande(), variantes)
    expect(statutCommande(partie)).toBe('Expédiée')
    expect(suiviCommande(partie, jour)?.colis[0].transporteur).toBe('Colissimo')
    const livree = versCommande(commande({ fulfillments: { nodes: [envoi({ latestShipmentStatus: 'DELIVERED' })] } }), variantes)
    expect(statutCommande(livree)).toBe('Livrée')
    expect(suiviCommande(livree, jour)).toBeNull()
  })

  it('un colis sur deux livré : la commande n’est pas livrée', () => {
    const c = versCommande(commande({ fulfillments: { nodes: [envoi({ latestShipmentStatus: 'DELIVERED' }), envoi()] } }), variantes)
    expect(statutCommande(c)).toBe('Expédiée')
  })

  it('retrait : en préparation, prête, remise', () => {
    const retrait = (fulfillmentStatus: string) => versCommande(commande({ shippingAddress: null, fulfillmentStatus, fulfillments: { nodes: [] } }), variantes)
    expect(suiviCommande(retrait('UNFULFILLED'), jour)?.detail).toBe('Whey, retrait à Coignières')
    expect(statutCommande(retrait('READY_FOR_PICKUP'))).toBe('Prête en boutique')
    expect(suiviCommande(retrait('READY_FOR_PICKUP'), jour)?.titre).toBe('Ta commande est prête')
    expect(statutCommande(retrait('FULFILLED'))).toBe('Remise en boutique')
  })

  it('carte cadeau seule : ni retrait ni livraison', () => {
    const c = versCommande(commande({ requiresShipping: false, shippingAddress: null, fulfillments: { nodes: [envoi({ trackingInformation: [] })] } }), variantes)
    expect(statutCommande(c)).toBe('Terminée')
  })

  it('produit retiré du site : pas de rachat, le parfum acheté reste', () => {
    const l = versCommande(commande(), new Map()).lineItems.nodes[0]
    expect(l.variant).toBeNull()
    expect(l.choix).toBe('Chocolat / 1 kg')
  })
})

describe('compte', () => {
  it('compte créé avec un e-mail seul : champs vides, jamais null', () => {
    expect(versIdentite({ id: 'c', firstName: null, lastName: null, creationDate: 'd', emailAddress: { emailAddress: 'a@exemple.fr' }, phoneNumber: null })).toEqual({
      id: 'c', firstName: '', lastName: '', createdAt: 'd', email: 'a@exemple.fr', phone: null,
    })
  })

  it('adresse : pays en code, inconnu laissé à Shopify', () => {
    expect(versAdresseShopify({ address1: '1 rue A', country: 'France', phone: '' })).toEqual({ address1: '1 rue A', countryCode: 'FR' })
    expect(versAdresseShopify({ country: 'Japon' })).toEqual({})
  })

  it('erreurs toujours en français', () => {
    expect(messageErreurCompte({ code: 'DELETING_CUSTOMER_DEFAULT_ADDRESS_NOT_ALLOWED' })).toContain('adresse par défaut')
    expect(messageErreurCompte({ code: 'INCONNU' })).toContain('réessaie')
  })
})
