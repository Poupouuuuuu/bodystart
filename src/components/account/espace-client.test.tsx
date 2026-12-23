// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CarteCagnotte from './CarteCagnotte'
import MesAchats from './MesAchats'
import type { LoyaltyMeState } from '@/hooks/useLoyaltyMe'
import type { CommandeCompte } from '@/lib/compte'

const addItem = vi.fn(async () => true)
vi.mock('@/hooks/useCart', () => ({ useCart: () => ({ addItem }) }))
vi.mock('@/context/CustomerContext', () => ({ useCustomer: () => ({ customer: { phone: '+33600000042' } }) }))
vi.mock('next/dynamic', () => ({ default: () => () => null }))

afterEach(cleanup)
const eur = (n: number) => ({ amount: n.toFixed(2), currencyCode: 'EUR' })
const texte = () => document.body.textContent!.replace(/[\u00a0\u202f]/g, ' ')

describe('carte de la cagnotte', () => {
  const carte = (etat: LoyaltyMeState) => render(<CarteCagnotte etat={etat} onRecharger={vi.fn()} telephone="+33600000042" />)
  const enrolled = (solde: number): LoyaltyMeState => ({
    kind: 'enrolled',
    customer: { id: 'x', firstName: 'C', referralCode: 'BS-X', loyaltyBalanceCents: solde, hasFirstPurchase: true, referralCommissionUntil: null },
    recentTransactions: [],
    totals: { earnedCents: 0, spentCents: 0 },
    referral: { filleulsCount: 0, earnedNetCents: 0 },
  })

  it('solde, numéro masqué, niveau et bon prêt', () => {
    const programme = { nom: 'Argent', tauxBp: 300, anneeCents: 12000, prochain: { nom: 'Or', tauxBp: 400, manqueCents: 18000 }, soldeCents: 650, detteCents: 0, bons: ['BON5'], cadeaux: [], cadeauCetteAnnee: false, expire: null }
    carte({ ...enrolled(650), programme } as LoyaltyMeState)
    expect(texte()).toContain('6,50 €')
    expect(texte()).toContain('06 •• •• •• 42')
    expect(texte()).toContain('Niveau Argent')
    expect(texte()).toContain('Tu gagnes 3 % sur chaque achat')
    expect(texte()).toContain("Encore 180 € d'achats cette année pour passer au niveau Or")
    expect(texte()).toContain("Ton bon de 5 € t'attend dans le panier")
    expect(texte()).not.toMatch(/créatine/i)
  })

  it('programme illisible : le solde reste, aucun bon n’est promis', () => {
    carte(enrolled(2850))
    expect(texte()).toContain('28,50 €')
    expect(texte()).not.toMatch(/bon prêt|t'attend dans le panier/i)
  })

  describe('activation', () => {
    const envoi = vi.fn()
    beforeEach(() => {
      envoi.mockReset().mockResolvedValue(new Response(JSON.stringify({ error: 'phone_refused' }), { status: 409 }))
      vi.stubGlobal('fetch', envoi)
    })
    afterEach(() => vi.unstubAllGlobals())

    it('demande l’accord avant tout envoi ; numéro déjà connu : propose le ticket, sans dire pourquoi', async () => {
      carte({ kind: 'not_enrolled', shopify: { email: '', firstName: '' } })
      const bouton = screen.getByRole('button', { name: 'Activer ma cagnotte' })
      fireEvent.click(bouton)
      expect(screen.getByRole('alert').textContent).toContain('Coche la case')
      expect(envoi).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('checkbox'))
      fireEvent.click(bouton)
      await waitFor(() => expect(screen.getByLabelText('Numéro du ticket')).toBeTruthy())
      expect(screen.queryByRole('alert')).toBeNull()
      expect(JSON.parse(envoi.mock.calls[0][1].body)).toMatchObject({ phone: '+33600000042', accord: true })
    })
  })
})

describe('mes achats', () => {
  const ligne = (o: { stock?: boolean; paye?: number; supprime?: boolean }) => ({
    title: 'Whey',
    quantity: 1,
    originalTotalPrice: eur(40),
    discountAllocations: [{ allocatedAmount: eur(40 - (o.paye ?? 40)) }],
    variant: o.supprime ? null : { id: 'gid://v', title: 'Chocolat', availableForSale: o.stock ?? true, image: null, price: eur(45), product: { handle: 'whey' } },
  })
  const commande = (l: ReturnType<typeof ligne>): CommandeCompte => ({
    id: 'o', orderNumber: 7, processedAt: '2026-12-20T10:00:00Z', financialStatus: 'PAID', fulfillmentStatus: 'FULFILLED',
    currentTotalPrice: eur(40), totalPrice: eur(40), shippingAddress: { city: 'Paris' }, lineItems: { nodes: [l] },
  })

  it('en vente : rachète la même variante, montant payé après remise', async () => {
    render(<MesAchats commandes={[commande(ligne({ paye: 36 }))]} />)
    expect(texte()).toContain('36,00 €')
    fireEvent.click(screen.getByRole('button', { name: 'Racheter Whey' }))
    await waitFor(() => expect(addItem).toHaveBeenCalledWith('gid://v'))
  })

  it('épuisé : alerte de retour ; offert ou retiré : pas de rachat', () => {
    render(<MesAchats commandes={[commande(ligne({ stock: false }))]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Me prévenir du retour' }))
    expect(document.querySelector('input[type=email]')).not.toBeNull()
    cleanup()
    render(<MesAchats commandes={[commande(ligne({ paye: 0 })), commande(ligne({ supprime: true }))]} />)
    expect(texte()).toContain('Offert')
    expect(texte()).toContain('Plus au catalogue')
    expect(screen.queryByRole('button')).toBeNull()
  })
})
