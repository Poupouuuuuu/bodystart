import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shopifyFetch } from './client'

const reponse = (status: number, corps: unknown) => new Response(JSON.stringify(corps), { status })
const ok = () => reponse(200, { data: { shop: { name: 'BodyStart' } } })

describe('client Shopify, réponse en échec', () => {
  const fetchFaux = vi.fn()
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', fetchFaux)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    fetchFaux.mockReset()
  })

  it('pendant la construction : redemande, et la page se construit', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    fetchFaux.mockRejectedValueOnce(new Error('réseau')).mockResolvedValueOnce(reponse(503, {})).mockResolvedValueOnce(ok())
    const lu = shopifyFetch('{ shop { name } }')
    await vi.runAllTimersAsync()
    expect(await lu).toEqual({ shop: { name: 'BodyStart' } })
    expect(fetchFaux).toHaveBeenCalledTimes(3)
  })

  it('pendant la construction : trois échecs, la mise en ligne s’arrête', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    fetchFaux.mockImplementation(async () => reponse(503, {}))
    const lu = expect(shopifyFetch('{ shop { name } }')).rejects.toThrow('HTTP 503')
    await vi.runAllTimersAsync()
    await lu
    expect(fetchFaux).toHaveBeenCalledTimes(3)
  })

  it('en ligne : un seul envoi', async () => {
    fetchFaux.mockImplementation(async () => reponse(503, {}))
    await expect(shopifyFetch('mutation { x }')).rejects.toThrow('HTTP 503')
    expect(fetchFaux).toHaveBeenCalledTimes(1)
  })
})
