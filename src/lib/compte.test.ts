import { describe, expect, it } from 'vitest'
import { choixLigne, detailCommande, mouvement, numeroMasque, payeLigne, statutCommande, suiviCommande, type CommandeCompte } from './compte'

const eur = (n: number) => ({ amount: n.toFixed(2), currencyCode: 'EUR' })
const NOW = new Date('2026-12-22T14:00:00Z')
const whey = (paye = 89.9, remise = 0) => ({
  title: 'Whey Native Protimuscle',
  quantity: 1,
  originalTotalPrice: eur(paye),
  discountAllocations: remise ? [{ allocatedAmount: eur(remise) }] : [],
  variant: { id: 'v', title: 'Chocolat / 2,25kg', availableForSale: true, image: null, price: eur(99.9) },
})
const commande = (x: Partial<CommandeCompte> = {}): CommandeCompte => ({
  id: 'o',
  orderNumber: 1042,
  processedAt: '2026-12-20T10:00:00Z',
  financialStatus: 'PAID',
  fulfillmentStatus: 'UNFULFILLED',
  currentTotalPrice: eur(89.9),
  totalPrice: eur(89.9),
  shippingAddress: { city: 'Paris' },
  lineItems: { nodes: [whey()] },
  ...x,
})
const RETRAIT = [{ key: '__click_and_collect', value: 'true' }]

describe('statut d’une commande, en français', () => {
  it.each([
    [{}, 'En préparation'],
    [{ fulfillmentStatus: 'IN_PROGRESS' }, 'En préparation'],
    [{ fulfillmentStatus: 'FULFILLED' }, 'Expédiée'],
    [{ fulfillmentStatus: 'PARTIALLY_FULFILLED' }, 'Expédiée en partie'],
    [{ fulfillmentStatus: 'FULFILLED', customAttributes: RETRAIT, shippingAddress: null }, 'Remise en boutique'],
    [{ fulfillmentStatus: 'FULFILLED', shippingAddress: null }, 'Terminée'],
    [{ financialStatus: 'PENDING' }, 'Paiement en attente'],
    [{ financialStatus: 'REFUNDED', fulfillmentStatus: 'FULFILLED' }, 'Remboursée'],
    [{ financialStatus: 'PARTIALLY_REFUNDED', fulfillmentStatus: 'FULFILLED' }, 'Expédiée, remboursée en partie'],
    [{ canceledAt: '2026-12-21T10:00:00Z' }, 'Annulée'],
    [{ fulfillmentStatus: 'RESTOCKED' }, 'Retournée'],
    [{ fulfillmentStatus: 'NOUVEAU_CODE' }, 'En cours'],
  ])('%o : %s', (x, attendu) => expect(statutCommande(commande(x))).toBe(attendu))
})

describe('suivi d’une commande en cours', () => {
  it('en préparation, livraison puis retrait', () => {
    const s = suiviCommande(commande(), NOW)!
    expect(s.titre).toBe('Ta commande est en préparation')
    expect(s.etapes.map((e) => [e.label, e.faite])).toEqual([['Payée', true], ['En préparation', true], ['Expédiée', false]])
    expect(suiviCommande(commande({ customAttributes: RETRAIT }), NOW)!.etapes[2].label).toBe('Remise en boutique')
  })

  it('expédiée : lien du transporteur, https seulement', () => {
    const c = commande({ fulfillmentStatus: 'FULFILLED', successfulFulfillments: [{ trackingCompany: 'Colissimo', trackingInfo: [{ number: '1', url: 'https://laposte.fr/1' }, { number: '2', url: 'javascript:alert(1)' }] }] })
    expect(suiviCommande(c, NOW)!.colis).toEqual([{ url: 'https://laposte.fr/1', transporteur: 'Colissimo' }])
  })

  it('rien pour une commande terminée, annulée, remboursée ou ancienne', () => {
    for (const x of [{ canceledAt: '2026-12-21T10:00:00Z' }, { financialStatus: 'REFUNDED' }, { financialStatus: 'PENDING' }, { fulfillmentStatus: 'FULFILLED', processedAt: '2026-11-01T10:00:00Z' }, { fulfillmentStatus: 'FULFILLED', customAttributes: RETRAIT }, { fulfillmentStatus: 'FULFILLED', shippingAddress: null }])
      expect(suiviCommande(commande(x), NOW), JSON.stringify(x)).toBeNull()
  })
})

describe('montants payés', () => {
  it('remise déduite, jamais le prix du jour', () => {
    expect(payeLigne(whey(89.9, 10))).toBe(7990)
    expect(payeLigne(whey(2.9, 2.9))).toBe(0)
  })

  it('le détail tombe juste : produits, remises, livraison, total', () => {
    const d = detailCommande(commande({ lineItems: { nodes: [whey(69.9, 6), whey(9.9)] }, totalShippingPrice: eur(4.9), totalPrice: eur(78.7), totalRefunded: eur(9.9) }))
    expect(d).toEqual([{ label: 'Produits', cents: 7980 }, { label: 'Remises', cents: -600 }, { label: 'Livraison', cents: 490 }, { label: 'Total payé', cents: 7870, fort: true }, { label: 'Remboursé', cents: -990 }])
    expect(d[0].cents + d[1].cents + d[2].cents).toBe(d[3].cents)
  })

  it('livraison offerte : 0 €', () => {
    const d = detailCommande(commande({ totalShippingPrice: eur(4.9), shippingDiscountAllocations: [{ allocatedAmount: eur(4.9) }] }))
    expect(d.find((l) => l.label === 'Livraison')?.cents).toBe(0)
  })

  it('parfum et format', () => expect(choixLigne(whey()).replace(/\u00a0/g, ' ')).toBe('Chocolat, 2,25 kg'))
})

describe('mouvements de cagnotte', () => {
  const m = (type: string, amountCents: number) => mouvement({ type, amountCents, relatedCustomerFirstName: 'Alex' })
  it('une annulation n’est jamais un gain', () => {
    expect(m('referral_commission', 350)).toEqual({ label: 'Achat parrainé (Alex)', cents: 350 })
    expect(m('referral_revoke', 350)).toEqual({ label: 'Achat parrainé remboursé (Alex)', cents: -350 })
    expect(m('spend', 500).cents).toBe(-500)
    expect(m('spend_reversal', 500).cents).toBe(500)
  })
  it('correction : le signe de la base ; type inconnu : jamais son code', () => {
    expect(m('adjustment', -200)).toEqual({ label: 'Correction', cents: -200 })
    expect(m('nouveau_type', 100).label).toBe('Correction')
  })
})

it('numéro masqué', () => {
  expect(numeroMasque('+33612345642')).toBe('06 •• •• •• 42')
  expect(numeroMasque('+32470123456')).toBe('•• •• •• 56')
  expect(numeroMasque(null)).toBeNull()
})

describe('mouvements de la nouvelle cagnotte', () => {
  it('chaque type a son libellé et son sens', () => {
    const m = (type: string, qui: string | null = null) => mouvement({ type, amountCents: 300, relatedCustomerFirstName: qui })
    expect([m('earn'), m('welcome_bonus'), m('referral_bonus', 'Tom'), m('earn_reversal'), m('expiry')]).toEqual([
      { label: 'Cagnotte gagnée', cents: 300 },
      { label: 'Bonus de premier achat', cents: 300 },
      { label: 'Parrainage (Tom)', cents: 300 },
      { label: 'Achat remboursé', cents: -300 },
      { label: 'Cagnotte expirée', cents: -300 },
    ])
  })
})
