import { describe, it, expect } from 'vitest'
import { pageSansMesure } from './pages-sans-mesure'

describe('pages sans mesure d’audience', () => {
  it('choix du mot de passe : aucun script tiers', () => {
    expect(pageSansMesure('/reset-password')).toBe(true)
    expect(pageSansMesure('/reset-password/lien')).toBe(true)
  })
  it('le reste du site garde la mesure', () => {
    for (const p of ['/', '/products', '/forgot-password', '/reset-passwords', '/account', null, undefined]) {
      expect(pageSansMesure(p)).toBe(false)
    }
  })
})
