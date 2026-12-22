import { describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }))
vi.mock('./compte-shopify', () => ({ lireIdentite: vi.fn(), SessionExpiree: class extends Error {} }))
import { jetonIdentite, poserSession } from './session'

const TRENTE_JOURS = 30 * 24 * 3600

function magasin() {
  const m = new Map<string, { value: string; maxAge?: number }>()
  return {
    m,
    get: (n: string) => m.get(n),
    set: (n: string, value: string, o?: { maxAge?: number }) => void m.set(n, { value, maxAge: o?.maxAge }),
  }
}
type Magasin = Parameters<typeof poserSession>[0]

describe('poserSession', () => {
  it('renouvellement sans jeton d’identité : celui de la connexion est gardé et prolongé avec la session', () => {
    const c = magasin()
    poserSession(c as unknown as Magasin, { acces: 'a1', renouvellement: 'r1', identite: 'i1', duree: 3600 })
    c.m.get('bs-compte-i')!.maxAge = 1 // presque fini
    poserSession(c as unknown as Magasin, { acces: 'a2', renouvellement: 'r2', identite: null, duree: 3600 })
    expect(jetonIdentite(c as unknown as Magasin)).toBe('i1')
    expect(c.m.get('bs-compte-i')!.maxAge).toBe(TRENTE_JOURS)
    expect(c.m.get('bs-compte-r')).toEqual({ value: 'r2', maxAge: TRENTE_JOURS })
  })

  it('aucun jeton d’identité connu : rien n’est inventé', () => {
    const c = magasin()
    poserSession(c as unknown as Magasin, { acces: 'a', renouvellement: null, identite: null, duree: 3600 })
    expect(c.m.has('bs-compte-i')).toBe(false)
  })
})
