import { beforeEach, describe, expect, it, vi } from 'vitest'

const adminFetch = vi.fn()
vi.mock('./client', () => ({ shopifyAdminFetch: (...args: unknown[]) => adminFetch(...args) }))

import { FIN_CODES_BS } from '@/lib/fidelite/codes-bs'
import { createReferralDiscountCode } from './loyalty-discounts'

describe('createReferralDiscountCode', () => {
  beforeEach(() => adminFetch.mockReset())

  it('crée le code BS- avec la date de fin commune du 31/03/2027 (option A du 14/12)', async () => {
    adminFetch.mockResolvedValue({
      discountCodeBasicCreate: { codeDiscountNode: { id: 'gid://shopify/DiscountCodeNode/1' }, userErrors: [] },
    })
    await expect(createReferralDiscountCode({ referralCode: 'BS-AB2CD' })).resolves.toBe('gid://shopify/DiscountCodeNode/1')
    const input = adminFetch.mock.calls[0][1].input
    expect(input.endsAt).toBe(FIN_CODES_BS)
    expect(input.code).toBe('BS-AB2CD')
    expect(input.customerGets.value.discountAmount.amount).toBe(10)
    expect(input.minimumRequirement.subtotal.greaterThanOrEqualToSubtotal).toBe(60)
  })
})
