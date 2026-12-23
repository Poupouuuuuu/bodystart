// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CONSENT_KEY } from './consent'
import { avecOrigine, DIRECT, lireArrivee } from './origine-visite'

const SITE = 'https://bodystart-nutrition.fr'
const JOUR = 86_400_000
const ACCORD = (v = 3, analytics = true) => localStorage.setItem(CONSENT_KEY, JSON.stringify({ necessary: true, analytics, marketing: false, v }))

/** Nouveau chargement de page : module neuf, adresse et référent donnés. */
async function charger(chemin: string, referent = '') {
  vi.resetModules()
  window.history.replaceState({}, '', chemin)
  Object.defineProperty(document, 'referrer', { value: referent, configurable: true })
  const m = await import('./origine-visite')
  m.noterArrivee()
  return m
}

beforeEach(() => localStorage.clear())

describe('lireArrivee', () => {
  it('campagne, sinon site référent, sinon accès direct ; jamais de paramètre dans la page', () => {
    expect(lireArrivee(`${SITE}/products/x?variant=1&utm_source=instagram&utm_medium=story&utm_campaign=noel&fbclid=abc`, 'https://l.instagram.com/')).toEqual({
      origine: 'instagram / story', campagne: 'noel', page: '/products/x',
    })
    expect(lireArrivee(`${SITE}/?gclid=secret`, 'https://www.google.com/search?q=whey')).toEqual({ origine: 'google.com', page: '/' })
    expect(lireArrivee(`${SITE}/blog/a`, '')).toEqual({ origine: DIRECT, page: '/blog/a' })
  })

  it('retour du site ou du paiement, page du mot de passe : pas une arrivée', () => {
    for (const r of [`${SITE}/products`, 'https://www.bodystart-nutrition.fr/', 'https://bodystart-nutrition-2.myshopify.com/checkouts/1', 'https://www.paypal.com/x']) {
      expect(lireArrivee(`${SITE}/`, r)).toBeNull()
    }
    expect(lireArrivee(`${SITE}/reset-password`, 'https://mail.google.com/')).toBeNull()
    expect(lireArrivee(`${SITE}/`, 'https://faux-bodystart-nutrition.fr/')?.origine).toBe('faux-bodystart-nutrition.fr')
  })

  it('valeurs de lien : e-mail écarté, longueur bornée', () => {
    expect(lireArrivee(`${SITE}/?utm_source=a@b.fr`, '')).toEqual({ origine: DIRECT, page: '/' })
    expect(lireArrivee(`${SITE}/?utm_source=${'x'.repeat(300)}`, '')!.origine).toHaveLength(80)
  })
})

describe('attributsOrigine : rien sans accord', () => {
  it('sans choix, refus, ou accord donné avant que le bandeau l’annonce : rien sur l’appareil', async () => {
    for (const poser of [() => {}, () => ACCORD(3, false), () => ACCORD(2)]) {
      localStorage.clear()
      poser()
      const m = await charger('/?utm_source=tiktok')
      expect(m.attributsOrigine()).toEqual([])
      expect(localStorage.getItem('bs-origine')).toBeNull()
    }
  })

  it('accord donné plus tard sur la même page : l’arrivée est gardée ; retiré : effacée', async () => {
    const m = await charger('/products/x?utm_source=tiktok&utm_campaign=whey')
    expect(m.attributsOrigine()).toEqual([])
    window.history.replaceState({}, '', '/blog')
    ACCORD()
    expect(m.attributsOrigine()).toEqual([
      { key: '_origine', value: 'tiktok' },
      { key: '_campagne', value: 'whey' },
      { key: '_arrivee', value: '/products/x' },
    ])
    ACCORD(3, false)
    expect(m.attributsOrigine()).toEqual([])
    expect(localStorage.getItem('bs-origine')).toBeNull()
  })

  it('30 jours au plus ; un accès direct ne remplace pas une campagne, une nouvelle campagne si', async () => {
    ACCORD()
    const t = Date.now()
    ;(await charger('/a?utm_source=tiktok')).attributsOrigine(t)
    let m = await charger('/b')
    expect(m.attributsOrigine(t + 29 * JOUR)[0].value).toBe('tiktok')
    m = await charger('/c', `${window.location.origin}/b`)
    expect(m.attributsOrigine(t + 30 * JOUR)).toEqual([])
    expect(localStorage.getItem('bs-origine')).toBeNull()
    ;(await charger('/a?utm_source=tiktok')).attributsOrigine(t)
    expect((await charger('/d', 'https://www.google.fr/')).attributsOrigine(t + JOUR)).toEqual([
      { key: '_origine', value: 'google.fr' },
      { key: '_arrivee', value: '/d' },
    ])
  })
})

describe('avecOrigine', () => {
  const o = [{ key: '_origine', value: 'google.fr' }, { key: '_arrivee', value: '/' }]
  it('garde les autres attributs, null si rien ne change, retire tout sans accord', () => {
    const panier = [{ key: '__click_and_collect', value: 'true' }, { key: 'vide', value: null }]
    const avec = avecOrigine(panier, o)
    expect(avec).toEqual([{ key: '__click_and_collect', value: 'true' }, ...o])
    expect(avecOrigine(avec!, o)).toBeNull()
    expect(avecOrigine(avec!, [])).toEqual([{ key: '__click_and_collect', value: 'true' }])
    expect(avecOrigine(panier, [])).toBeNull()
  })
})
