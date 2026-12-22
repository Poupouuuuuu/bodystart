// @vitest-environment jsdom
/** Tiroir du panier (refonte 2027) : ce que le client lit avant de payer. */
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { EtatPalier } from '@/lib/paliers'
import type { EtatCadeaux } from '@/lib/paliers/panier'
import type { CartItem } from '@/lib/shopify/types'

vi.mock('next/link', () => ({
  default: ({ children, ...p }: { children: React.ReactNode }) => createElement('a', p, children),
}))
vi.mock('@/components/ui/Image', () => ({ default: (p: { src: string; alt: string }) => createElement('img', { src: p.src, alt: p.alt }) }))
vi.mock('./RelaisPanier', () => ({ default: () => createElement('p', null, 'Relais') }))

import JaugePanier, { JaugeLivraison } from './JaugePanier'
import LignePanier from './LignePanier'
import ReceptionPanier from './ReceptionPanier'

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
  const p = { portOffert: false, seuil: 85, enCours: false, onChoisir: () => {} }

  it('coûts affichés avant le paiement', () => {
    render(<ReceptionPanier retrait={false} {...p} />)
    expect(texte()).toContain('Retrait à CoignièresGratuit, immédiat')
    expect(texte()).toContain('Point relais ou domicile4,90 € ou 6,90 €')
    expect(texte()).not.toContain('Avec un code promo')
  })
  it('livraison offerte : la règle du code promo est dite', () => {
    render(<ReceptionPanier retrait={false} {...p} portOffert />)
    expect(texte()).toContain('Point relais ou domicileOffert')
    expect(texte()).toContain('Avec un code promo, il faut 85 € après la remise.')
  })
  it('en retrait : pas de point relais, et on peut revenir à la livraison', () => {
    const choisir = vi.fn()
    render(<ReceptionPanier retrait {...p} onChoisir={choisir} />)
    expect(texte()).not.toContain('Relais')
    fireEvent.click(screen.getByRole('radio', { name: /Point relais/ }))
    expect(choisir).toHaveBeenCalledWith(false)
  })
})
