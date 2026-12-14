import { describe, expect, it } from 'vitest'
import {
  codeParrainageBs,
  FIN_CODES_BS,
  gidRemiseACode,
  mutationsFinCodesBs,
  planFinCodesBs,
  type NoeudRemise,
} from './codes-bs'

function remise(id: number, code: string, extra: Partial<NonNullable<NoeudRemise['discount']>> = {}): NoeudRemise {
  return {
    id: `gid://shopify/DiscountNode/${id}`,
    discount: {
      __typename: 'DiscountCodeBasic',
      title: `Parrainage ${code} (parrain@example.com)`,
      status: 'ACTIVE',
      endsAt: null,
      codes: { nodes: [{ code }] },
      customerGets: { value: { __typename: 'DiscountAmount', amount: { amount: '10.0' } } },
      minimumRequirement: { __typename: 'DiscountMinimumSubtotal', greaterThanOrEqualToSubtotal: { amount: '60.0' } },
      ...extra,
    },
  }
}

describe('FIN_CODES_BS', () => {
  it('tombe le 31/03/2027 à 23:59:59, heure de Paris', () => {
    const paris = new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Europe/Paris',
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(FIN_CODES_BS))
    expect(paris).toBe('31/03/2027 23:59:59')
  })
})

describe('gidRemiseACode', () => {
  it('donne le DiscountCodeNode de même numéro', () => {
    expect(gidRemiseACode('gid://shopify/DiscountNode/123')).toBe('gid://shopify/DiscountCodeNode/123')
    expect(gidRemiseACode('gid://shopify/DiscountCodeNode/123')).toBe('gid://shopify/DiscountCodeNode/123')
    expect(gidRemiseACode('gid://shopify/DiscountAutomaticNode/123')).toBeNull()
  })
})

describe('codeParrainageBs', () => {
  it('reconnaît une remise de parrainage BS- et la garde telle quelle', () => {
    expect(codeParrainageBs(remise(1, 'BS-AB2CD'))).toEqual({
      id: 'gid://shopify/DiscountCodeNode/1',
      code: 'BS-AB2CD',
      status: 'ACTIVE',
      endsAt: null,
      anomalie: null,
    })
  })

  it('signale une remise modifiée (montant ou minimum)', () => {
    const c = codeParrainageBs(
      remise(2, 'BS-EF3GH', {
        customerGets: { value: { __typename: 'DiscountPercentage' } },
        minimumRequirement: null,
      })
    )
    expect(c?.anomalie).toBe('remise différente de 10 €, minimum différent de 60 €')
  })

  it('ignore les autres remises (ambassadeur, BIENVENUE5, automatiques, plusieurs codes)', () => {
    expect(codeParrainageBs(remise(3, 'BS-AB2CD', { title: 'Ambassadeur BS-AB2CD' }))).toBeNull()
    expect(codeParrainageBs(remise(4, 'BIENVENUE5', { title: 'Parrainage BIENVENUE5' }))).toBeNull()
    expect(codeParrainageBs({ id: 'gid://shopify/DiscountNode/5', discount: { __typename: 'DiscountAutomaticBasic' } })).toBeNull()
    expect(
      codeParrainageBs(remise(6, 'BS-AB2CD', { codes: { nodes: [{ code: 'BS-AB2CD' }, { code: 'BS-ZZ9ZZ' }] } }))
    ).toBeNull()
    expect(codeParrainageBs({ id: 'gid://shopify/DiscountNode/7', discount: null })).toBeNull()
  })
})

describe('planFinCodesBs', () => {
  it('sépare les codes à mettre à jour, ceux déjà à jour et ceux à regarder', () => {
    const plan = planFinCodesBs([
      remise(10, 'BS-AAAAA'),
      remise(11, 'BS-BBBBB', { endsAt: '2027-03-31T21:59:59.000Z' }),
      remise(12, 'BS-CCCCC', { endsAt: '2027-12-31T23:00:00Z' }),
      remise(10, 'BS-AAAAA'),
      remise(13, 'BS-DDDDD', { title: 'Code donné à la main' }),
      remise(14, 'NOEL10', { title: 'Noël' }),
    ])
    expect(plan.aMettreAJour.map((c) => c.code)).toEqual(['BS-AAAAA', 'BS-CCCCC'])
    expect(plan.dejaAJour.map((c) => c.code)).toEqual(['BS-BBBBB'])
    expect(plan.aRegarder).toEqual([{ id: 'gid://shopify/DiscountNode/13', codes: ['BS-DDDDD'] }])
  })
})

describe('mutationsFinCodesBs', () => {
  const codes = planFinCodesBs([remise(1, 'BS-AAAAA'), remise(2, 'BS-BBBBB'), remise(3, 'BS-CCCCC')]).aMettreAJour

  it('ne change que la date de fin, par lots avec alias', () => {
    const docs = mutationsFinCodesBs(codes, 2)
    expect(docs).toHaveLength(2)
    expect(docs[0]).toContain('# BS-AAAAA, BS-BBBBB')
    expect(docs[0]).toContain(
      'c1: discountCodeBasicUpdate(id: "gid://shopify/DiscountCodeNode/2", basicCodeDiscount: { endsAt: "2027-03-31T21:59:59Z" })'
    )
    expect(docs[0]).not.toMatch(/customerGets|minimumRequirement|combinesWith|title/)
    expect(docs[1]).toContain('c0: discountCodeBasicUpdate(id: "gid://shopify/DiscountCodeNode/3"')
  })

  it('refuse un identifiant inattendu ou une taille de lot invalide', () => {
    expect(() => mutationsFinCodesBs([{ ...codes[0], id: 'x" } mutation {' }])).toThrow(/inattendu/)
    expect(() => mutationsFinCodesBs(codes, 0)).toThrow(/taille/)
  })
})
