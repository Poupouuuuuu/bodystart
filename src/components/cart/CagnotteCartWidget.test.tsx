// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ etat: { kind: 'logged_out' } as object, cart: {} as object }))
vi.mock('@/lib/fidelite/ouverture', () => ({ CAGNOTTE_OUVERTE: true }))
vi.mock('@/context/CustomerContext', () => ({ useCustomer: () => ({ isLoggedIn: false, isLoading: false }) }))
vi.mock('@/hooks/useLoyaltyMe', () => ({ useLoyaltyMe: () => ({ state: m.etat, refresh: () => {} }) }))
vi.mock('@/hooks/useCart', () => ({ useCart: () => ({ cart: m.cart, closeCart: () => {} }) }))
vi.mock('./BonsPanier', () => ({ default: () => null }))
import { CagnotteCartWidget } from './CagnotteCartWidget'

const euros = { amount: '50.0', currencyCode: 'EUR' }
const panier = (isGiftCard: boolean) => ({ discountCodes: [], cost: { subtotalAmount: euros }, lines: { nodes: [{ id: 'l', quantity: 1, cost: { totalAmount: euros }, merchandise: { product: { isGiftCard } } }] } })
const texte = () => document.body.textContent?.replace(/\u00a0/g, ' ') ?? ''
afterEach(cleanup)

describe('cagnotte dans le panier', () => {
  it('visiteur : dit quoi faire avant de payer, sans promettre un gain automatique', () => {
    m.cart = panier(false)
    render(<CagnotteCartWidget />)
    expect(texte()).toBe('Connecte-toi pour gagner 3 % sur cet achat. Tu peux aussi le faire après, dans les 30 jours.')
    expect(screen.getByRole('link').getAttribute('href')).toBe('/login?redirect=/account')
  })

  it('carte cadeau seule : aucune promesse, connecté ou non', () => {
    m.cart = panier(true)
    for (const kind of ['logged_out', 'not_enrolled']) {
      m.etat = { kind }
      render(<CagnotteCartWidget />)
      expect(texte()).toBe('')
      cleanup()
    }
  })
})
