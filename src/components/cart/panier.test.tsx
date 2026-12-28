// @vitest-environment jsdom
/** Tiroir du panier (refonte 2027) : ce que le client lit avant de payer. */
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { EtatPalier } from '@/lib/paliers'
import type { EtatCadeaux } from '@/lib/paliers/panier'
import type { CartItem } from '@/lib/shopify/types'

vi.mock('next/link', () => ({
  default: ({ children, ...p }: { children: React.ReactNode }) => createElement('a', p, children),
}))
vi.mock('@/components/ui/Image', () => ({ default: (p: { src: string; alt: string }) => createElement('img', { src: p.src, alt: p.alt }) }))
const panier = vi.hoisted(() => ({ valeur: {} as Record<string, unknown> }))
vi.mock('@/hooks/useCart', () => ({ useCart: () => panier.valeur }))
vi.mock('@/hooks/useCadeaux', () => ({
  useCadeaux: () => ({ etat: { etats: [], affiches: {}, lignesOffertes: [], offertsParAchat: 0 }, visible: false, baseCadeau: () => null, retirerCadeau: vi.fn(), ajouterCadeau: vi.fn(), choisirVariante: vi.fn() }),
}))
vi.mock('./CagnotteCartWidget', () => ({ CagnotteCartWidget: () => null }))
vi.mock('./CodeLienPanier', () => ({ default: () => null }))

import CadeauxPanier from './CadeauxPanier'
import CartDrawer from './CartDrawer'
import LignePanier from './LignePanier'

const texte = () => (document.body.textContent ?? '').replace(/[\u00a0\u202f]/g, ' ')
afterEach(cleanup)

const palier = (montant: number, type: 'cadeau' | 'livraison', libelle: string, base: number, plus: Partial<EtatPalier> = {}): EtatPalier => ({
  palier: { montant, type, libelle },
  base,
  atteint: base >= montant,
  reste: Math.max(0, montant - base),
  variantesDispo: [],
  lignes: [],
  refuse: false,
  nonAccorde: false,
  parAchat: 0,
  ...plus,
})

describe('CadeauxPanier', () => {
  const etat = (barre: Partial<EtatPalier>, offertsParAchat = 0) => ({ etats: [palier(60, 'cadeau', 'Crunch Bar offerte', 70, barre)], offertsParAchat }) as unknown as EtatCadeaux
  it('cadeau retiré par le client : il peut le reprendre', () => {
    const ajouter = vi.fn()
    render(<CadeauxPanier etat={etat({ refuse: true })} onAjouter={ajouter} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter mon cadeau' }))
    expect(ajouter).toHaveBeenCalledWith(60)
  })
  it('rien à dire, ou cadeau que Shopify n’accorde pas : rien d’affiché', () => {
    const { container } = render(<CadeauxPanier etat={etat({ refuse: true, nonAccorde: true })} onAjouter={() => {}} />)
    expect(container.textContent).toBe('')
  })
})

const ligne = (plus: Record<string, unknown> = {}, produit: Record<string, unknown> = {}) =>
  ({
    id: 'l1',
    quantity: 1,
    attributes: [],
    cost: { totalAmount: { amount: '89.9', currencyCode: 'EUR' }, subtotalAmount: { amount: '89.9', currencyCode: 'EUR' } },
    merchandise: {
      id: 'v1',
      title: 'Chocolat / 2.25kg',
      image: { url: 'https://cdn.shopify.com/chocolat.png', altText: null, width: 1, height: 1 },
      product: { id: 'p1', title: 'Whey Native', handle: 'whey-native', featuredImage: { url: 'https://cdn.shopify.com/vanille.png' }, ...produit },
    },
    ...plus,
  }) as unknown as CartItem

const gestes = { onQuantite: () => {}, onRetirer: () => {}, onVariante: () => {}, onOuvrirFiche: () => {} }
const base = { quantite: 1, enCours: false, fige: false, cadeau: null, offert: false, ...gestes }

describe('LignePanier', () => {
  it('montre la photo et la déclinaison choisies', () => {
    const { container } = render(<LignePanier item={ligne()} {...base} />)
    expect(container.querySelector('img')?.getAttribute('src')).toContain('chocolat')
    expect(texte()).toContain('Chocolat, 2,25 kg')
    expect(texte()).toContain('89,90 €')
  })
  it('cadeau : offert, sans quantité, parfum au choix', () => {
    const choisir = vi.fn()
    const etat = palier(60, 'cadeau', 'Crunch Bar offerte', 70, {
      variantesDispo: [{ id: 'v1', nom: 'Crunch Bar Peanut Butter Cup' }, { id: 'v2', nom: 'Crunch Bar Cookie' }],
    })
    render(<LignePanier item={ligne()} {...base} cadeau={{ etat }} offert onVariante={choisir} />)
    expect(texte()).toContain('Offerte')
    expect(screen.queryByRole('button', { name: /quantité/ })).toBeNull()
    expect(screen.getByRole('option', { name: 'Cookie' })).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'v2' } })
    expect(choisir).toHaveBeenCalledWith('v2')
  })
  it('carte cadeau : une par commande, sans quantité', () => {
    render(<LignePanier item={ligne({}, { isGiftCard: true })} {...base} />)
    expect(texte()).toContain('Une carte cadeau par commande')
    expect(screen.queryByRole('button', { name: /quantité/ })).toBeNull()
  })
})

describe('panier allégé : la livraison se choisit au paiement', () => {
  const barre = { variantId: 'crunch', nom: 'Crunch Bar', parfum: 'Salted Caramel', image: null, price: '2.9', currency: 'EUR' }
  const reponse = { items: [], creatine: null, petits: [], cadeaux: [], barre }
  const montrer = async (prix: number, plus: Record<string, unknown> = {}, cart: Record<string, unknown> = {}) => {
    const argent = { amount: String(prix), currencyCode: 'EUR' }
    panier.valeur = {
      cart: {
        id: 'c1', checkoutUrl: 'https://paiement.test/', attributes: [], discountCodes: [], discountAllocations: [], totalQuantity: 1,
        lines: { nodes: [ligne({ cost: { totalAmount: argent, subtotalAmount: argent } })] },
        cost: { subtotalAmount: argent, totalAmount: argent },
        ...cart,
      },
      isOpen: true, isLoading: false, isInitializing: false, closeCart: vi.fn(), updateItem: vi.fn(), removeItem: vi.fn(),
      addItem: vi.fn(async () => true), flushCartUpdates: vi.fn(async () => {}), setCartAttributes: vi.fn(async () => {}), poserMode: vi.fn(async () => {}), lienPaiement: vi.fn(async () => 'https://paiement.test/retrait'),
      ...plus,
    }
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => reponse })))
    await act(async () => void render(<CartDrawer />))
  }
  beforeEach(() => () => vi.unstubAllGlobals())
  const retrait = () => screen.getByRole('checkbox', { name: 'Je viens le chercher à Coignières, gratuit' }) as HTMLInputElement

  it('44,90 € : ce qu’il manque, le prix de la livraison, le total sans port', async () => {
    await montrer(44.9)
    expect(texte()).toContain('Plus que 25,10 € pour le point relais offert.')
    expect(texte()).toContain('Livraisondès 5,90 €, ou retrait gratuit')
    expect(texte()).toContain('Total44,90 €')
    expect(texte()).toContain('Point relais à 5,90 € : à l’étape suivante, onglet « Point de retrait ».')
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    expect(retrait().checked).toBe(false)
    expect(texte()).not.toContain('Ajoute une barre')
  })
  it('69,80 € : la barre qui offre le point relais, ajoutée en un toucher', async () => {
    await montrer(69.8)
    expect(texte()).toContain('Ajoute une barre : point relais offert')
    expect(texte()).toContain('Crunch Bar Salted Caramel, 2,90 € au lieu de 5,90 € de livraison.')
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Ajouter une Crunch Bar Salted Caramel au panier' })))
    expect(panier.valeur.addItem).toHaveBeenCalledWith('crunch', 1)
  })
  it('81,80 € puis 119,80 €', async () => {
    await montrer(81.8)
    expect(texte()).toContain('Point relais offert. Plus que 28,20 € pour le domicile.')
    expect(texte()).toContain('Livraisonofferte en point relais')
    cleanup()
    await montrer(119.8)
    expect(texte()).toContain('Livraison offerte.')
    expect(texte()).toContain('Livraisonofferte')
    expect(screen.getAllByText('Atteint :', { exact: false })).toHaveLength(2)
  })
  it('retrait coché : enregistré, plus de barre, et le paiement s’ouvre dessus', async () => {
    await montrer(69.8, {}, { attributes: [{ key: '__click_and_collect', value: 'true' }] })
    expect(retrait().checked).toBe(true)
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(texte()).not.toContain('Ajoute une barre')
    expect(texte()).toContain('Tu confirmes le retrait à l’étape suivante.')
    const partir = vi.fn()
    vi.stubGlobal('location', { set href(u: string) { partir(u) } })
    fireEvent.click(screen.getByRole('link', { name: 'Commander' }))
    await waitFor(() => expect(partir).toHaveBeenCalledWith('https://paiement.test/retrait'))
    expect(panier.valeur.lienPaiement).toHaveBeenCalledWith(true)
  })
  it('client connecté : le paiement se prépare toujours, et l’adresse posée ne change pas le total', async () => {
    const argent = (n: string) => ({ amount: n, currencyCode: 'EUR' })
    await montrer(81.8, { compteAuPaiement: true }, {
      cost: { subtotalAmount: argent('81.8'), totalAmount: argent('86.61') },
      discountAllocations: [{ code: 'X', discountedAmount: argent('4.09') }],
    })
    expect(texte()).toContain('Total77,71 €')
    expect(texte()).toContain('Point relais offert : à l’étape suivante, onglet « Point de retrait ».')
    const commander = screen.getByRole('link', { name: 'Commander' }) as HTMLAnchorElement
    expect(commander.href).toBe('https://paiement.test/?sso=silent')
    const partir = vi.fn()
    vi.stubGlobal('location', { set href(u: string) { partir(u) } })
    fireEvent.click(commander)
    await waitFor(() => expect(partir).toHaveBeenCalledWith('https://paiement.test/retrait'))
    expect(panier.valeur.lienPaiement).toHaveBeenCalledWith(false)
  })
  it('cocher enregistre le retrait ; décocher l’enlève', async () => {
    await montrer(44.9)
    await act(async () => void fireEvent.click(retrait()))
    const poses = () => (panier.valeur.setCartAttributes as ReturnType<typeof vi.fn>).mock.calls.map(([a]) => a[0].value)
    expect(poses()).toEqual(['true'])
    expect(panier.valeur.poserMode).toHaveBeenCalledWith(true)
    await act(async () => void fireEvent.click(retrait()))
    expect(poses()).toEqual(['true', 'false'])
  })
  it('carte cadeau seule : ni barre, ni retrait', async () => {
    const argent = { amount: '50', currencyCode: 'EUR' }
    await montrer(50, {}, { lines: { nodes: [ligne({ cost: { totalAmount: argent, subtotalAmount: argent } }, { isGiftCard: true })] } })
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(texte()).toContain('Carte cadeauEnvoyée par e-mail')
  })
})
