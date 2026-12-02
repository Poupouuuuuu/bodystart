import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

const { shopifyAdminFetch, getPromesseNewsletter } = vi.hoisted(() => ({
  shopifyAdminFetch: vi.fn(),
  getPromesseNewsletter: vi.fn(),
}))
vi.mock('@/lib/shopify/client', () => ({ shopifyAdminFetch }))
vi.mock('@/lib/shopify/newsletter-promesse', () => ({ getPromesseNewsletter }))

import { GET, POST } from './route'
import { MESSAGES_NEWSLETTER } from '@/lib/newsletter-inscription'

const demande = (body: unknown) =>
  new NextRequest('https://bodystart-nutrition.fr/api/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

const trouve = (etat: string | null) => ({
  customers: { nodes: [{ id: 'gid://shopify/Customer/1', emailMarketingConsent: etat ? { marketingState: etat } : null }] },
})
const aucun = { customers: { nodes: [] } }
const requetes = () => shopifyAdminFetch.mock.calls.map((c) => String(c[0]).match(/(query|mutation) (\w+)/)?.[2])

beforeEach(() => {
  shopifyAdminFetch.mockReset()
  getPromesseNewsletter.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('POST /api/subscribe : ce qui s’est passé, sans promesse non tenue', () => {
  it('déjà abonné : rien ne change, aucune promesse', async () => {
    shopifyAdminFetch.mockResolvedValueOnce(trouve('SUBSCRIBED'))
    const res = await POST(demande({ email: 'Lea@Exemple.fr ' }))
    expect(await res.json()).toEqual({ success: true, status: 'deja_abonne', promesse: false })
    expect(requetes()).toEqual(['FindCustomer'])
    expect(getPromesseNewsletter).not.toHaveBeenCalled()
  })

  it('connu mais pas abonné (caisse, roue) : abonné, sans étiquette popup-10 ni promesse', async () => {
    shopifyAdminFetch
      .mockResolvedValueOnce(trouve('NOT_SUBSCRIBED'))
      .mockResolvedValueOnce({ customerEmailMarketingConsentUpdate: { userErrors: [] } })
    const res = await POST(demande({ email: 'lea@exemple.fr' }))
    expect(await res.json()).toEqual({ success: true, status: 'reabonne', promesse: false })
    expect(requetes()).toEqual(['FindCustomer', 'UpdateConsent'])
  })

  it('nouveau contact : créé avec popup-10 ; promesse selon le métachamp', async () => {
    for (const promesse of [true, false]) {
      shopifyAdminFetch.mockReset()
      shopifyAdminFetch.mockResolvedValueOnce(aucun).mockResolvedValueOnce({ customerCreate: { customer: { id: 'x' }, userErrors: [] } })
      getPromesseNewsletter.mockResolvedValueOnce(promesse)
      const res = await POST(demande({ email: 'nouveau@exemple.fr' }))
      expect(await res.json()).toEqual({ success: true, status: 'nouveau', promesse })
      expect(shopifyAdminFetch.mock.calls[1][1]).toMatchObject({ input: { tags: ['newsletter', 'popup-10'] } })
    }
  })

  it('refus de Shopify : 422 et message clair ; e-mail invalide : 400', async () => {
    shopifyAdminFetch.mockResolvedValueOnce(aucun).mockResolvedValueOnce({
      customerCreate: { customer: null, userErrors: [{ field: ['email'], message: 'Email is invalid' }] },
    })
    const refus = await POST(demande({ email: 'x@exemple.fr' }))
    expect(refus.status).toBe(422)
    expect(await refus.json()).toEqual({ error: MESSAGES_NEWSLETTER.refusee })
    const invalide = await POST(demande({ email: 'pas-un-email' }))
    expect(invalide.status).toBe(400)
  })

  it('panne : 500, message de panne', async () => {
    shopifyAdminFetch.mockRejectedValueOnce(new Error('réseau'))
    const res = await POST(demande({ email: 'x@exemple.fr' }))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: MESSAGES_NEWSLETTER.panne })
  })
})

describe('GET /api/subscribe : la popup ne s’affiche que si l’offre est tenue', () => {
  it('renvoie la promesse, en cache court', async () => {
    getPromesseNewsletter.mockResolvedValueOnce(false)
    const res = await GET()
    expect(await res.json()).toEqual({ promesse: false })
    expect(res.headers.get('cache-control')).toContain('s-maxage=300')
  })
})
