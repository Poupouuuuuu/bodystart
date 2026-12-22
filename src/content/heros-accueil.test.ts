import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { IMAGES_LOCALES } from '@/lib/images-locales'
import { DIAPOS, diaposEnStock, diaposVisibles, H1_ACCUEIL, type DiapoAccueil } from './heros-accueil'

describe('images du haut de l’accueil', () => {
  it('une à six images, dont une toujours affichée, et la requête visée pour le H1', () => {
    expect(DIAPOS.length).toBeGreaterThan(0)
    expect(DIAPOS.length).toBeLessThanOrEqual(6)
    expect(DIAPOS.filter((d) => !d.stock && !d.du && !d.au).map((d) => d.cle)).toContain('boutique')
    expect(H1_ACCUEIL).toBe('Compléments alimentaires et nutrition sportive à Coignières.')
    expect(new Set(DIAPOS.map((d) => d.cle)).size).toBe(DIAPOS.length)
  })

  it('un bouton vers une fiche : l’image dépend du stock de cette fiche', () => {
    for (const d of DIAPOS) {
      const fiche = d.boutons.find((b) => b.href.startsWith('/products/'))?.href.slice('/products/'.length)
      if (fiche) expect(d.stock, d.cle).toEqual({ fiche })
    }
  })

  it('produit épuisé ou retiré : son image se cache, la boutique reste', () => {
    const fiche = (handle: string, tags: string[] = [], availableForSale = true) => ({ handle, tags, availableForSale })
    const plein = [
      fiche('whey-native-protimuscle'),
      fiche('dedicated-nutrition-micronized-creatine-monohydrate'),
      fiche('mutant-mass', ['gainer'], false),
      fiche('game-changer-mass-gainer-3-kg', ['gainer']),
      fiche('collagene-hydrolyse-osavi-type-i-iii-poudre-660-g'),
    ]
    const cles = (c: typeof plein) => diaposEnStock(DIAPOS, c).map((d) => d.cle)
    expect(cles(plein)).toEqual(['whey', 'creatine', 'masse', 'collagene', 'boutique'])
    expect(cles(plein.map((p) => (p.handle.startsWith('whey') ? { ...p, availableForSale: false } : p)))[0]).toBe('creatine')
    expect(cles(plein.slice(0, 3))).toEqual(['whey', 'creatine', 'boutique'])
    expect(cles(plein.map((p) => ({ ...p, availableForSale: false })))).toEqual(['boutique'])
    // Shopify indisponible : on ne cache rien.
    expect(cles([])).toHaveLength(DIAPOS.length)
  })

  it('fichiers présents, tailles générées, textes complets et sans tiret long', () => {
    for (const d of DIAPOS) {
      for (const f of [d.large, d.telephone]) expect(existsSync(`public${f}`), f).toBe(true)
      expect(IMAGES_LOCALES[d.large], d.large).toEqual([1440, 1920, 2560, 3840])
      expect(d.alt.length, d.cle).toBeGreaterThan(20)
      expect([1, 2], d.cle).toContain(d.boutons.length)
      for (const b of d.boutons) expect(b.href, d.cle).toMatch(/^(\/|https:\/\/)/)
      expect([d.alt, ...d.titre, d.texte].join(' '), d.cle).not.toMatch(/[–—]|undefined/)
    }
  })

  it('adresse et horaires tirés des données de la boutique', () => {
    const texte = DIAPOS.find((d) => d.cle === 'boutique')?.texte.replace(/\u00a0/g, ' ')
    expect(texte).toBe('8 Rue du Pont des Landes, Coignières. Du lundi au samedi, 11 h à 19 h.')
  })

  it('dates en heure de Paris, bornes incluses', () => {
    const base = DIAPOS[1]
    const liste: DiapoAccueil[] = [
      { ...base, cle: 'toujours' },
      { ...base, cle: 'jours', du: '2027-01-04', au: '2027-01-10' },
      { ...base, cle: 'heures', du: '2027-07-01 09:00', au: '2027-07-01 18:00' },
    ]
    const a = (iso: string) => diaposVisibles(new Date(iso), liste).map((d) => d.cle)
    // Hiver, UTC+1 : minuit à Paris = 23 h UTC la veille.
    expect(a('2027-01-03T22:59:00Z')).toEqual(['toujours'])
    expect(a('2027-01-03T23:00:00Z')).toEqual(['toujours', 'jours'])
    expect(a('2027-01-10T22:59:00Z')).toEqual(['toujours', 'jours'])
    expect(a('2027-01-10T23:00:00Z')).toEqual(['toujours'])
    // Été, UTC+2.
    expect(a('2027-07-01T06:59:00Z')).toEqual(['toujours'])
    expect(a('2027-07-01T07:00:00Z')).toEqual(['toujours', 'heures'])
    expect(a('2027-07-01T16:01:00Z')).toEqual(['toujours'])
  })
})
