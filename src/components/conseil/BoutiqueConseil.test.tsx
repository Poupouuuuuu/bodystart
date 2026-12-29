import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BoutiqueConseil from './BoutiqueConseil'

const rendre = (iso: string) => {
  vi.setSystemTime(new Date(iso))
  return renderToStaticMarkup(<BoutiqueConseil />).replace(/\u00a0/g, ' ')
}

describe('carte boutique : fermetures des fêtes', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('dit les fermetures à venir, avec le lien vers les horaires', () => {
    const html = rendre('2026-12-28T12:00:00Z')
    expect(html).toContain('Fermé du 31 décembre au 3 janvier, réouverture lundi 4 janvier à 11 h')
    expect(html).toContain('href="/stores#horaires-fetes"')
  })

  it('ligne retirée seule une fois le 03/01 passé', () => {
    expect(rendre('2027-01-03T22:00:00Z')).toContain('réouverture lundi 4 janvier')
    const apres = rendre('2027-01-03T23:00:01Z')
    expect(apres).not.toContain('réouverture lundi')
    expect(apres).toContain('Ouvert les jours fériés')
  })
})
