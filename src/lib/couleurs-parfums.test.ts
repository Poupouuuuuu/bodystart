import { describe, expect, it } from 'vitest'
import { COULEUR_INCONNUE, fondParfum, teintesParfum } from './couleurs-parfums'

describe('couleurs des parfums', () => {
  it('ignore la casse, les accents et l’apostrophe typographique', () => {
    expect(teintesParfum('CAFE LATTE')).toEqual(teintesParfum('Café latte'))
    expect(teintesParfum('Cookies ’N Cream')).toEqual(teintesParfum("Cookies 'N Cream"))
    expect(teintesParfum(' cookies  & cream ')).toEqual(teintesParfum('Cookies & Cream'))
  })

  it('la maquette l’emporte sur la table par famille', () => {
    expect(fondParfum('Chocolat')).toBe('#4A2A1A')
    expect(fondParfum('Watermelon')).toBe('linear-gradient(135deg, #EF5668 50%, #5FAE56 50%)')
    expect(fondParfum('Framboise')).toBe('#D6334A')
  })

  it('parfum inconnu : gris, jamais une couleur inventée', () => {
    expect(teintesParfum('Energy Burst')).toEqual([COULEUR_INCONNUE])
    expect(fondParfum('')).toBe(COULEUR_INCONNUE)
  })
})
