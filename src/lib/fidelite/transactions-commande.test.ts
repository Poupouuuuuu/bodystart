import { beforeEach, describe, expect, it, vi } from 'vitest'

const adminFetch = vi.fn()
vi.mock('@/lib/shopify/client', () => ({
  shopifyAdminFetch: (...args: unknown[]) => adminFetch(...args),
}))

import { gidCommande, lireTransactionsCommande } from './transactions-commande'

describe('gidCommande', () => {
  it("accepte l'id numérique du webhook ou un gid", () => {
    expect(gidCommande(6123456789)).toBe('gid://shopify/Order/6123456789')
    expect(gidCommande(' 6123456789 ')).toBe('gid://shopify/Order/6123456789')
    expect(gidCommande('gid://shopify/Order/42')).toBe('gid://shopify/Order/42')
    expect(() => gidCommande('caisse-12')).toThrow(/invalide/)
  })
})

describe('lireTransactionsCommande', () => {
  beforeEach(() => adminFetch.mockReset())

  it('renvoie les transactions de la commande', async () => {
    const transactions = [
      { gateway: 'gift_card', kind: 'SALE', status: 'SUCCESS', amountSet: { shopMoney: { amount: '20.0' } } },
    ]
    adminFetch.mockResolvedValue({ order: { id: 'gid://shopify/Order/7', transactions } })
    await expect(lireTransactionsCommande('7')).resolves.toEqual(transactions)
    expect(adminFetch).toHaveBeenCalledWith(expect.stringContaining('transactions(first: 100)'), {
      id: 'gid://shopify/Order/7',
    })
  })

  it('refuse une commande introuvable plutôt que de rendre une liste vide', async () => {
    adminFetch.mockResolvedValue({ order: null })
    await expect(lireTransactionsCommande(8)).rejects.toThrow(/introuvable/)
  })
})
