import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { IMAGES_LOCALES } from '@/lib/images-locales'
import { DIAPOS, diaposVisibles, type DiapoAccueil } from './heros-accueil'

describe('images du haut de l’accueil', () => {
  it('une à six images, la première sans dates et avec la requête visée dans le H1', () => {
    expect(DIAPOS.length).toBeGreaterThan(0)
    expect(DIAPOS.length).toBeLessThanOrEqual(6)
    expect(DIAPOS[0].du ?? DIAPOS[0].au).toBeUndefined()
    expect(DIAPOS[0].h1).toBe('Compléments alimentaires et nutrition sportive à Coignières.')
    expect(DIAPOS.slice(1).every((d) => d.h1 === undefined)).toBe(true)
    expect(new Set(DIAPOS.map((d) => d.cle)).size).toBe(DIAPOS.length)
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
