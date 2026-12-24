// @vitest-environment jsdom
/** Tiroir du panier (refonte 2027) : ce que le client lit avant de payer. */
import { createElement, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { EtatPalier } from '@/lib/paliers'
import type { EtatCadeaux } from '@/lib/paliers/panier'
import type { CartItem } from '@/lib/shopify/types'

vi.mock('next/link', () => ({
  default: ({ children, ...p }: { children: React.ReactNode }) => createElement('a', p, children),
}))
vi.mock('@/components/ui/Image', () => ({ default: (p: { src: string; alt: string }) => createElement('img', { src: p.src, alt: p.alt }) }))
const panier = vi.hoisted(() => ({ relayPickup: null as unknown, selectRelayPickup: vi.fn(), clearRelayPickup: vi.fn() }))
vi.mock('@/hooks/useCart', () => ({ useCart: () => panier }))
vi.mock('@/context/CustomerContext', () => ({ useCustomer: () => ({ customer: null }) }))
// La carte de Mondial Relay : un choix, une fermeture, ou une panne.
vi.mock('next/dynamic', () => ({
  default: () => (p: { onSelected: (s: unknown) => void; onClose: () => void; onUnavailable: () => void }) =>
    createElement('div', { role: 'dialog' }, ...(['onSelected', 'onClose', 'onUnavailable'] as const).map((k) => createElement('button', { key: k, onClick: () => p[k]({ id: '1' }) }, k))),
}))

import JaugePanier, { JaugeLivraison } from './JaugePanier'
import LignePanier from './LignePanier'
import ReceptionPanier, { rappelReception } from './ReceptionPanier'
import { attributsReception, lireReception, RELAY_ATTRIBUTE_KEYS, type Reception } from '@/lib/mondialRelay'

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
const echelle = (base: number, barre: Partial<EtatPalier> = {}) =>
  ({
    etats: [
      palier(60, 'cadeau', 'Crunch Bar offerte', base, barre),
      palier(85, 'livraison', 'Livraison offerte (Mondial Relay ou Colissimo)', base),
      palier(100, 'cadeau', 'Shaker offert', base),
    ],
    baseCadeaux: base,
    horsBase: false,
    offertsParAchat: 0,
  }) as unknown as EtatCadeaux

describe('JaugePanier', () => {
  it('annonce le prochain palier et ce qu’il manque', () => {
    render(<JaugePanier etat={echelle(36.9)} onAjouter={() => {}} />)
    expect(texte()).toContain('Plus que 23,10 € pour ta Crunch Bar offerte.')
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('37')
    expect(screen.queryByText('Atteint :', { exact: false })).toBeNull()
  })
  it('tous les paliers atteints', () => {
    render(<JaugePanier etat={echelle(126.8)} onAjouter={() => {}} />)
    expect(texte()).toContain('Tous les paliers sont atteints.')
    expect(screen.getAllByText('Atteint :', { exact: false })).toHaveLength(3)
  })
  it('cadeau retiré par le client : il peut le reprendre', () => {
    const ajouter = vi.fn()
    render(<JaugePanier etat={echelle(70, { refuse: true })} onAjouter={ajouter} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter mon cadeau' }))
    expect(ajouter).toHaveBeenCalledWith(60)
  })
  it('cadeau que Shopify n’accorde pas : plus annoncé', () => {
    render(<JaugePanier etat={echelle(70, { nonAccorde: true })} onAjouter={() => {}} />)
    expect(texte()).not.toContain('Crunch Bar')
  })
  it('sans paliers : la livraison offerte seule', () => {
    render(<JaugeLivraison valeur={36.9} seuil={85} />)
    expect(texte()).toContain('Plus que 48,10 € pour la livraison offerte.')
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
    expect(texte()).toContain('Offert')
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

describe('ReceptionPanier', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-29T14:00:00+01:00')) // mardi, boutique ouverte
    return () => vi.useRealTimers()
  })
  const p = { reception: null, portOffert: false, seuil: 85, enCours: false, onChoisir: () => {} }
  const cliquer = (nom: RegExp) => {
    const radio = screen.getByRole('radio', { name: nom })
    fireEvent.pointerDown(radio)
    fireEvent.click(radio)
  }
  /** Le tiroir garde le choix : même chose ici. */
  function Tiroir(props: Partial<Parameters<typeof ReceptionPanier>[0]>) {
    const [reception, setReception] = useState<Reception | null>(props.reception ?? null)
    return <ReceptionPanier {...p} {...props} reception={reception} onChoisir={setReception} />
  }

  it('trois choix avec leur coût, aucun coché d’avance', () => {
    render(<ReceptionPanier {...p} />)
    expect(texte()).toContain('Retrait à CoignièresGratuit, immédiat')
    expect(texte()).toContain('Point relais4,90 €')
    expect(texte()).toContain('Domicile6,90 €')
    expect(screen.getAllByRole('radio').some((r) => (r as HTMLInputElement).checked)).toBe(false)
    expect(texte()).not.toContain('code promo')
  })
  it('livraison offerte : la règle du code promo est dite, sauf en retrait', () => {
    render(<Tiroir portOffert />)
    expect(texte()).toContain('Point relaisOffertDomicileOffert')
    expect(texte()).toContain('avec un code promo, il faut 85 € après la remise.')
    cliquer(/Retrait/)
    expect(texte()).not.toContain('code promo')
  })
  it('point relais : la carte s’ouvre au toucher, pas au clavier', () => {
    render(<Tiroir />)
    cliquer(/Point relais/)
    fireEvent.click(screen.getByText('onSelected'))
    expect(panier.selectRelayPickup).toHaveBeenCalledWith({ id: '1' })
    expect(screen.queryByRole('dialog')).toBeNull()
    // Déjà choisi, et coché d'avance au paiement : rien à refaire.
    expect(texte()).not.toContain('Au paiement, choisis')
    expect(texte()).toMatch(/Arrivée estimée entre le \w+ \d\d\/\d\d et le \w+ \d\d\/\d\d/)
    cliquer(/Domicile/)
    // Le relais est coché d'avance au paiement : le rappel est au-dessus de « Commander ».
    expect(texte()).not.toContain('Au paiement, choisis')
    const relais = screen.getByRole('radio', { name: /Point relais/ })
    fireEvent.keyDown(relais, { key: 'ArrowUp' })
    fireEvent.click(relais)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Choisir sur la carte' })).toBeTruthy()
  })
  it('livraison offerte : rien à rechoisir au paiement sous le mode', () => {
    render(<Tiroir portOffert />)
    cliquer(/Point relais/)
    expect(texte()).not.toContain('Au paiement, choisis')
    cliquer(/Domicile/)
    expect(texte()).not.toContain('Au paiement, choisis')
  })
  it('carte en panne : c’est dit, on peut réessayer, et le choix reste', () => {
    render(<Tiroir />)
    cliquer(/Point relais/)
    fireEvent.click(screen.getByText('onUnavailable'))
    expect(texte()).toContain('La carte des relais ne répond pas. Tu peux commander quand même.')
    expect((screen.getByRole('radio', { name: /Point relais/ }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
  it('rappel sous le total', () => {
    const lu = (r: Reception | null, offert = false) => rappelReception(r, offert).replace(/\u00a0/g, ' ')
    expect([lu(null), lu('relais'), lu('domicile'), lu('retrait'), lu(null, true), lu('relais', true)]).toEqual([
      'Choisis : retrait gratuit ou livraison dès 4,90 €', 'Dont point relais : 4,90 €', 'Dont domicile : 6,90 €',
      'Retrait gratuit à Coignières', 'Choisis : retrait gratuit ou livraison offerte', 'Point relais offert',
    ])
  })
})

describe('choix enregistré dans le panier', () => {
  const ID = 'gid://shopify/Location/1'
  const poser = (panier: { key: string; value: string }[], mode: Reception) => {
    const { poser, retirer } = attributsReception(mode, ID)
    const out = new Set([...retirer, ...poser.map((a) => a.key)])
    return [...panier.filter((a) => !out.has(a.key)), ...poser]
  }
  it('se relit tel quel, et un changement ne laisse rien de contradictoire', () => {
    const relais = [...poser([{ key: 'source', value: 'guide-conseil' }], 'relais'), { key: RELAY_ATTRIBUTE_KEYS[0], value: 'FR-1' }]
    expect(lireReception([])).toBeNull()
    expect(lireReception(relais)).toBe('relais')
    const domicile = poser(relais, 'domicile')
    expect(lireReception(domicile)).toBe('domicile')
    expect(domicile.map((a) => a.key)).not.toContain(RELAY_ATTRIBUTE_KEYS[0])
    const retrait = poser(relais, 'retrait')
    expect(lireReception(retrait)).toBe('retrait')
    expect(retrait.map((a) => a.key)).toEqual(['source', '__click_and_collect', 'pickup_location_id'])
    // Panier d'avant le 23/12/2026 : un point choisi, sans la nouvelle clé.
    expect(lireReception([{ key: RELAY_ATTRIBUTE_KEYS[0], value: 'FR-1' }])).toBe('relais')
  })
})
