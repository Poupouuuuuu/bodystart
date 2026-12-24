import { describe, expect, it } from 'vitest'
import { adressePourPanier, cocherLeChoix, livraisonPrete, sansPort, type AdressePanier } from './livraison-paiement'
import type { Reception } from './mondialRelay'
import type { ShopifyCart } from './shopify/types'

/**
 * Shopify tel qu'observé sur de vrais paniers le 24/12/2026 : sans adresse,
 * aucun mode ; le moins cher coché, le domicile quand tout est offert ; le
 * choix tenu par son identifiant, qui change avec le tarif ; le port dans le total.
 */
function boutique(produits: number) {
  const etat = { produits, adresse: null as AdressePanier | null, choix: null as string | null, retrait: false, email: null as string | null, appels: [] as string[] }
  const panier = (): ShopifyCart => {
    const offert = etat.produits >= 85
    const modes = [
      { titre: 'Domicile – Colissimo', prix: offert ? 0 : 6.9 },
      { titre: 'Point relais – Mondial Relay', prix: offert ? 0 : 4.9 },
    ]
      .map((m) => ({ handle: `${m.titre}|${m.prix}`, title: m.titre, prix: m.prix }))
      .sort((a, b) => a.prix - b.prix)
    const visible = !!etat.adresse && !etat.retrait
    const coche = modes.find((m) => m.handle === etat.choix) ?? modes[0]
    const euros = (n: number) => ({ amount: n.toFixed(2), currencyCode: 'EUR' })
    return sansPort({
      id: 'c', checkoutUrl: 'https://paiement', totalQuantity: 1, lines: { nodes: [] }, discountCodes: [],
      cost: { subtotalAmount: euros(etat.produits), totalAmount: euros(etat.produits + (visible ? coche.prix : 0)) },
      buyerIdentity: { email: etat.email, preferences: { delivery: { deliveryMethod: etat.retrait ? ['PICK_UP'] : ['SHIPPING'] } } },
      deliveryGroups: { nodes: visible ? [{ id: 'g', selectedDeliveryOption: { handle: coche.handle, title: coche.title, estimatedCost: euros(coche.prix) }, deliveryOptions: modes }] : [] },
    })
  }
  const actions = {
    ajouterAdresse: async (_: string, adresse: AdressePanier) => (etat.appels.push('adresse'), (etat.adresse = adresse), panier()),
    choisir: async (_: string, choix: { deliveryOptionHandle: string }[]) => (etat.appels.push('choix'), (etat.choix = choix[0].deliveryOptionHandle), panier()),
    changerMode: async (_: ShopifyCart, mode: string) => (etat.appels.push(mode), (etat.retrait = mode === 'PICK_UP'), panier()),
  }
  return { etat, panier, actions }
}
const coche = (c: ShopifyCart) => c.deliveryGroups?.nodes[0]?.selectedDeliveryOption?.title?.split(' –')[0] ?? null
const FR = { countryCode: 'FR' } as const

describe('le mode choisi dans le panier est coché au paiement', () => {
  it.each([
    ['relais', 99.8, 'Point relais'], ['domicile', 99.8, 'Domicile'], ['relais', 49.9, 'Point relais'], ['domicile', 49.9, 'Domicile'],
  ] as const)('%s à %s €', async (reception, produits, attendu) => {
    const b = boutique(produits)
    const c = await cocherLeChoix(b.panier(), reception, FR, b.actions)
    expect(coche(c)).toBe(attendu)
    expect(livraisonPrete(c, reception)).toBe(true)
    expect(c.cost.totalAmount.amount).toBe(produits.toFixed(2)) // le port reste affiché à part
  })

  it('passage des 85 €, dans les deux sens et par un code : le choix est reposé', async () => {
    for (const reception of ['relais', 'domicile'] as const) {
      const b = boutique(99.8)
      let c = await cocherLeChoix(b.panier(), reception, FR, b.actions)
      for (const montant of [49.9, 84.36, 138.7]) {
        b.etat.produits = montant
        c = await cocherLeChoix(b.panier(), reception, FR, b.actions)
        expect([montant, coche(c)]).toEqual([montant, reception === 'relais' ? 'Point relais' : 'Domicile'])
      }
      expect(b.etat.appels.filter((a) => a === 'adresse')).toHaveLength(1)
    }
  })

  it('déjà bon, ou rien de choisi : aucun appel', async () => {
    const b = boutique(99.8)
    await cocherLeChoix(b.panier(), 'relais', FR, b.actions)
    const n = b.etat.appels.length
    await cocherLeChoix(b.panier(), 'relais', FR, b.actions)
    await cocherLeChoix(b.panier(), null, FR, b.actions)
    expect(b.etat.appels).toHaveLength(n)
  })

  it('retrait, puis changement d’avis', async () => {
    const b = boutique(99.8)
    const suite: Reception[] = ['relais', 'retrait', 'domicile', 'retrait', 'relais']
    for (const r of suite) expect(livraisonPrete(await cocherLeChoix(b.panier(), r, FR, b.actions), r)).toBe(true)
    expect(coche(b.panier())).toBe('Point relais')
  })

  it('tarif introuvable (renommé dans Shopify) : rien de forcé, et ce n’est pas « prêt »', async () => {
    const b = boutique(99.8)
    b.etat.adresse = FR
    const c = b.panier()
    c.deliveryGroups!.nodes[0].deliveryOptions = [{ handle: 'x', title: 'Standard' }]
    expect(livraisonPrete(await cocherLeChoix(c, 'relais', FR, b.actions), 'relais')).toBe(false)
    expect(b.etat.appels).toEqual([])
  })
})

describe('adressePourPanier', () => {
  const adresse = { address1: '1 rue A', address2: null, city: 'Lyon', zip: '69002', country: 'France', phone: '+33600000000' }
  it('client connecté : son adresse complète ; sinon le pays seul', () => {
    expect(adressePourPanier({ firstName: 'Ana', lastName: 'B', defaultAddress: adresse })).toEqual({ countryCode: 'FR', address1: '1 rue A', city: 'Lyon', zip: '69002', firstName: 'Ana', lastName: 'B', phone: '+33600000000' })
    for (const c of [null, { defaultAddress: null }, { defaultAddress: { ...adresse, zip: '' } }, { defaultAddress: { ...adresse, country: 'Belgique', zip: '10000' } }]) expect(adressePourPanier(c)).toEqual({ countryCode: 'FR' })
  })
})
