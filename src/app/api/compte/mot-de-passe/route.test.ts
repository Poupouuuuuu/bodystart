import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

const { shopifyFetch } = vi.hoisted(() => ({ shopifyFetch: vi.fn() }))
vi.mock('@/lib/shopify/client', () => ({ shopifyFetch }))

import { POST } from './route'
import { GET as lienGET } from '@/app/(nutrition)/reset-password/lien/route'
import { COOKIE_LIEN_COMPTE } from '@/lib/lien-compte'
import { MESSAGES_COMPTE, estRefusDuLien } from '@/lib/erreurs-compte'

const RESET = 'https://bodystart-nutrition-2.myshopify.com/account/reset/123/abcdef0123456789-1764590400'
const ACTIVATE = 'https://bodystart-nutrition-2.myshopify.com/account/activate/123/abcdef0123456789-1764590400'

const demande = (body: unknown, cookie?: string) =>
  new NextRequest('https://bodystart-nutrition.fr/api/compte/mot-de-passe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { cookie: `${COOKIE_LIEN_COMPTE}=${encodeURIComponent(cookie)}` } : {}),
    },
    body: JSON.stringify(body),
  })

const ok = { customerAccessToken: { accessToken: 'jeton-client', expiresAt: '2027-01-01T00:00:00Z' }, customerUserErrors: [] }

beforeEach(() => shopifyFetch.mockReset())
afterEach(() => vi.restoreAllMocks())

describe('GET /reset-password/lien', () => {
  it('lien valide : cookie httpOnly posé et redirection sans le jeton dans l’adresse', () => {
    const res = lienGET(new NextRequest(`https://bodystart-nutrition.fr/reset-password/lien?url=${encodeURIComponent(RESET)}`))
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('https://bodystart-nutrition.fr/reset-password')
    const cookie = res.cookies.get(COOKIE_LIEN_COMPTE)
    expect(cookie?.value).toBe(RESET)
    expect(cookie?.httpOnly).toBe(true)
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('lien invalide : même page, sans cookie', () => {
    const res = lienGET(new NextRequest('https://bodystart-nutrition.fr/reset-password/lien?url=https%3A%2F%2Fexemple.com%2Fx'))
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('https://bodystart-nutrition.fr/reset-password')
    expect(res.cookies.get(COOKIE_LIEN_COMPTE)?.value ?? '').toBe('')
  })
})

describe('POST /api/compte/mot-de-passe', () => {
  it('réinitialisation : customerResetByUrl avec le lien du cookie, jeton renvoyé, cookie effacé', async () => {
    shopifyFetch.mockResolvedValue({ customerResetByUrl: ok })
    const res = await POST(demande({ password: 'secret123' }, RESET))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ accessToken: 'jeton-client', expiresAt: '2027-01-01T00:00:00Z' })
    expect(shopifyFetch.mock.calls[0][0]).toContain('customerResetByUrl')
    expect(shopifyFetch.mock.calls[0][1]).toEqual({ url: RESET, password: 'secret123' })
    expect(res.cookies.get(COOKIE_LIEN_COMPTE)?.value ?? '').toBe('')
  })

  it('activation : customerActivateByUrl', async () => {
    shopifyFetch.mockResolvedValue({ customerActivateByUrl: ok })
    const res = await POST(demande({ password: 'secret123' }, ACTIVATE))
    expect(res.status).toBe(200)
    expect(shopifyFetch.mock.calls[0][0]).toContain('customerActivateByUrl')
  })

  it('sans cookie : lien expiré, Shopify pas appelé', async () => {
    const res = await POST(demande({ password: 'secret123' }))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ messages: [MESSAGES_COMPTE.lienExpire], lienExpire: true })
    expect(shopifyFetch).not.toHaveBeenCalled()
  })

  it('jeton refusé par Shopify : lien expiré', async () => {
    shopifyFetch.mockResolvedValue({
      customerResetByUrl: { customerAccessToken: null, customerUserErrors: [{ code: 'TOKEN_INVALID', field: ['resetUrl'], message: 'x' }] },
    })
    const res = await POST(demande({ password: 'secret123' }, RESET))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ messages: [MESSAGES_COMPTE.lienExpire], lienExpire: true })
  })

  it('mot de passe trop court : message précis, lien gardé', async () => {
    shopifyFetch.mockResolvedValue({
      customerResetByUrl: { customerAccessToken: null, customerUserErrors: [{ code: 'TOO_SHORT', field: ['password'], message: 'x' }] },
    })
    const res = await POST(demande({ password: 'abc' }, RESET))
    expect(await res.json()).toEqual({ messages: [MESSAGES_COMPTE.motDePasseCourt], lienExpire: false })
    expect(res.cookies.get(COOKIE_LIEN_COMPTE)).toBeUndefined()
  })

  it('client inconnu (erreur GraphQL globale de Shopify) : lien expiré', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    shopifyFetch.mockRejectedValue(new Error('Shopify GraphQL: Client non identifié'))
    const res = await POST(demande({ password: 'secret123' }, RESET))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ messages: [MESSAGES_COMPTE.lienExpire], lienExpire: true })
  })

  it('refus du lien ou panne : distinction sur le texte de lib/shopify/client', () => {
    expect(estRefusDuLien('Shopify GraphQL: Client non identifié')).toBe(true)
    expect(estRefusDuLien('Shopify GraphQL HTTP 500')).toBe(false)
    expect(estRefusDuLien('Shopify GraphQL: Throttled')).toBe(false)
    expect(estRefusDuLien('Shopify GraphQL: réponse sans données')).toBe(false)
    expect(estRefusDuLien('fetch failed')).toBe(false)
  })

  it('panne Shopify : 502, nouvel essai possible', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    shopifyFetch.mockRejectedValue(new Error('réseau'))
    const res = await POST(demande({ password: 'secret123' }, RESET))
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ messages: [MESSAGES_COMPTE.nouveauMotDePasseImpossible], lienExpire: false })
  })

  it('mot de passe vide : refusé sans appeler Shopify', async () => {
    const res = await POST(demande({}, RESET))
    expect(res.status).toBe(400)
    expect(shopifyFetch).not.toHaveBeenCalled()
  })
})
