import { describe, expect, it } from 'vitest'
import { phraseLivraison } from '../livraison-panier'
import { baseLivraison } from './index'

// Contrôlé le 23/12/2026 sur deux vrais paniers Shopify : le port offert se décide
// sur le total APRÈS le code. La barre doit dire la même chose.
describe('point relais offert avec un code partenaire (−5 %)', () => {
  it('72 € passent à 68,40 € : il manque 1,60 €, le port est dû', () => {
    expect(phraseLivraison(baseLivraison(72, 3.6))).toMatchObject({ reste: 1.6, apres: ' pour le point relais offert.' })
  })
  it('73,69 € passent à 70,01 € : point relais offert', () => {
    expect(phraseLivraison(baseLivraison(73.69, 3.68)).avant).toContain('Point relais offert.')
  })
})
