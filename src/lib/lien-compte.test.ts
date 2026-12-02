import { describe, it, expect } from 'vitest'
import { lireLienCompte } from './lien-compte'

const RESET = 'https://bodystart-nutrition-2.myshopify.com/account/reset/9876543210/0a1b2c3d4e5f6a7b-1764590400'
const ACTIVATE = 'https://bodystart-nutrition-2.myshopify.com/account/activate/9876543210/f00dcafe12345678-1764590400'

describe('lien « choisir un mot de passe » des e-mails Shopify', () => {
  it('reconnaît un lien de réinitialisation et un lien d’activation', () => {
    expect(lireLienCompte(RESET)).toEqual({ type: 'reset', url: RESET })
    expect(lireLienCompte(ACTIVATE)).toEqual({ type: 'activate', url: ACTIVATE })
  })

  it('nettoie le lien : requête, ancre et barre finale retirées, hôte en minuscules', () => {
    expect(lireLienCompte(`${RESET}/?utm_source=email#top`)?.url).toBe(RESET)
    expect(lireLienCompte(RESET.replace('bodystart-nutrition-2', 'BODYSTART-NUTRITION-2'))?.url).toBe(RESET)
  })

  it('accepte le domaine du site (si le domaine principal change un jour)', () => {
    expect(lireLienCompte('https://bodystart-nutrition.fr/account/reset/1/abcdef12-345')?.type).toBe('reset')
  })

  it('refuse tout le reste', () => {
    for (const brut of [
      undefined,
      '',
      'pas une url',
      RESET.replace('https:', 'http:'),
      RESET.replace('bodystart-nutrition-2.myshopify.com', 'exemple.com'),
      RESET.replace('bodystart-nutrition-2.myshopify.com', 'myshopify.com.exemple.com'),
      RESET.replace('bodystart-nutrition-2.myshopify.com', 'autre-boutique.myshopify.com'),
      RESET.replace('bodystart-nutrition-2.myshopify.com', 'bodystart-nutrition-2.myshopify.com.exemple.com'),
      RESET.replace('https://', 'https://moi:secret@'),
      RESET.replace('.com/', '.com:8443/'),
      RESET.replace('/reset/', '/login/'),
      RESET.replace('9876543210', 'abc'),
      'https://bodystart-nutrition-2.myshopify.com/account/reset/1/court',
      'https://bodystart-nutrition-2.myshopify.com/account/reset/1/jeton%20avec%20espace',
      `${RESET}/encore`,
      'https://x.myshopify.com/' + 'a'.repeat(700),
    ]) {
      expect(lireLienCompte(brut), String(brut)).toBeNull()
    }
  })
})
