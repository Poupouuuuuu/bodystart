// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HerosCarrousel, { type DiapoRendue } from './HerosCarrousel'

const diapo = (cle: string, plus: Partial<DiapoRendue> = {}): DiapoRendue => ({
  cle,
  alt: `Photo ${cle}`,
  titre: [cle],
  texte: `Texte ${cle}`,
  fetes: null,
  boutons: [{ label: `Voir ${cle}`, href: `/${cle}` }],
  image: { large: `/${cle}-large.webp`, srcSet: `/${cle}-1440.webp 1440w`, sizes: '100vw', telephone: `/${cle}-tel.webp` },
  ...plus,
})
const DIAPOS = [diapo('un', { h1: 'Requête visée.' }), diapo('deux'), diapo('trois')]

let reduit = false
const active = () => [...document.querySelectorAll('[aria-roledescription="diapositive"]')].findIndex((d) => d.classList.contains('visible'))
const images = () => [...document.querySelectorAll('img')].map((i) => i.alt)
const avancer = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const recevoir = () => document.querySelectorAll('img').forEach((i) => fireEvent.load(i))

describe('images qui défilent en haut de l’accueil', () => {
  beforeEach(() => {
    reduit = false
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', () => ({ matches: reduit }))
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('sans JavaScript : première image, tous les textes, un seul h1, aucune commande', () => {
    const html = renderToStaticMarkup(<HerosCarrousel diapos={DIAPOS} />)
    expect(html.match(/<h1/g)).toHaveLength(1)
    expect(html.match(/<h2/g)).toHaveLength(2)
    expect(html.match(/<img/g)).toHaveLength(1)
    expect(html).toContain('un-tel.webp')
    for (const d of DIAPOS) expect(html).toContain(d.texte)
    expect(html).not.toContain('<button')
  })

  it('demande l’image suivante, puis défile en boucle', () => {
    render(<HerosCarrousel diapos={DIAPOS} />)
    expect(images()).toEqual(['Photo un', 'Photo deux'])
    recevoir()
    avancer(6500)
    expect(active()).toBe(1)
    expect(images()).toEqual(['Photo un', 'Photo deux', 'Photo trois'])
    recevoir()
    avancer(6500)
    expect(active()).toBe(2)
    avancer(6500)
    expect(active()).toBe(0)
  })

  it('attend l’image suivante si elle n’est pas arrivée', () => {
    render(<HerosCarrousel diapos={DIAPOS} />)
    avancer(8000)
    expect(active()).toBe(0)
    recevoir()
    avancer(1000)
    expect(active()).toBe(1)
  })

  it('pause, reprise, points et flèches', () => {
    render(<HerosCarrousel diapos={DIAPOS} />)
    recevoir()
    fireEvent.click(screen.getByLabelText('Mettre en pause'))
    avancer(20000)
    expect(active()).toBe(0)
    fireEvent.click(screen.getByLabelText('Image 3 : trois'))
    expect(active()).toBe(2)
    fireEvent.click(screen.getByLabelText('Image suivante'))
    expect(active()).toBe(0)
    fireEvent.keyDown(screen.getByRole('region'), { key: 'ArrowLeft' })
    expect(active()).toBe(2)
    recevoir()
    fireEvent.click(screen.getByLabelText('Faire défiler'))
    avancer(6500)
    expect(active()).toBe(0)
  })

  it('glissement au doigt, mais pas pendant un défilement vertical', () => {
    render(<HerosCarrousel diapos={DIAPOS} />)
    const zone = screen.getByRole('region')
    const glisser = (dx: number, dy: number) => {
      fireEvent.touchStart(zone, { touches: [{ clientX: 200, clientY: 200 }] })
      fireEvent.touchEnd(zone, { changedTouches: [{ clientX: 200 + dx, clientY: 200 + dy }] })
    }
    glisser(-60, 10)
    expect(active()).toBe(1)
    glisser(-60, 180)
    expect(active()).toBe(1)
    glisser(60, 0)
    expect(active()).toBe(0)
  })

  it('s’arrête quand l’onglet est caché', () => {
    render(<HerosCarrousel diapos={DIAPOS} />)
    recevoir()
    const cache = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    fireEvent(document, new Event('visibilitychange'))
    avancer(20000)
    expect(active()).toBe(0)
    cache.mockReturnValue(false)
    fireEvent(document, new Event('visibilitychange'))
    avancer(6500)
    expect(active()).toBe(1)
    cache.mockRestore()
  })

  it('aucun défilement si le visiteur demande moins d’animations', () => {
    reduit = true
    render(<HerosCarrousel diapos={DIAPOS} />)
    recevoir()
    avancer(30000)
    expect(active()).toBe(0)
    expect(screen.getByLabelText('Faire défiler')).toBeDefined()
  })

  it('une seule image : ni commande ni défilement', () => {
    render(<HerosCarrousel diapos={DIAPOS.slice(0, 1)} />)
    avancer(20000)
    expect(active()).toBe(0)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })
})
