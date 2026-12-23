import { describe, expect, it } from 'vitest'
import { baseLivraison } from './index'

// Contrôlé le 23/12/2026 sur deux vrais paniers Shopify : le port offert dès
// 85 € se décide sur le total APRÈS le code. La jauge doit dire la même chose.
describe('livraison offerte avec un code partenaire (−5 %)', () => {
  it('87 € passent à 82,65 € : il manque 2,35 €, le port est dû', () => {
    expect(baseLivraison(87, 4.35)).toBe(82.65)
  })
  it('89,48 € passent à 85,01 € : port offert', () => {
    expect(baseLivraison(89.48, 4.47)).toBeGreaterThanOrEqual(85)
  })
})
