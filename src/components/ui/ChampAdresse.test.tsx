// @vitest-environment jsdom
import { createElement, useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ChampAdresse, { type AdresseProposee } from './ChampAdresse'

const choix = vi.fn<(a: AdresseProposee) => void>()
function Essai() {
  const [v, setV] = useState('')
  return createElement(ChampAdresse, { id: 'a', value: v, onSaisie: setV, onChoix: (a: AdresseProposee) => (setV(a.rue), choix(a)) })
}
const reponse = (...p: object[]) => vi.fn(async () => ({ ok: true, json: async () => ({ features: p.map((properties) => ({ properties })) }) }))
const maison = { type: 'housenumber', name: '8 Rue du Pont des Landes', postcode: '78310', city: 'Coignières' }
const rue = { type: 'street', name: 'Rue du Pont de Chevreuse', postcode: '78310', city: 'Coignières' }

const champ = () => screen.getByRole('combobox') as HTMLInputElement
const taper = async (texte: string, attente = 300) => {
  fireEvent.change(champ(), { target: { value: texte } })
  await act(async () => void (await vi.advanceTimersByTimeAsync(attente)))
}
const liste = () => screen.queryAllByRole('option').map((o) => o.textContent)

beforeEach(() => {
  vi.useFakeTimers()
  choix.mockReset()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('champ d’adresse', () => {
  it('quelques lettres : la liste ; un appui remplit rue, code postal et ville', async () => {
    vi.stubGlobal('fetch', reponse(maison, { type: 'municipality', name: 'Coignières', postcode: '78310', city: 'Coignières' }))
    render(createElement(Essai))
    await taper('8 rue du pont')
    expect(liste()).toEqual(['8 Rue du Pont des Landes78310 Coignières'])
    fireEvent.click(screen.getByRole('option'))
    expect(choix).toHaveBeenCalledWith({ rue: '8 Rue du Pont des Landes', codePostal: '78310', ville: 'Coignières' })
    expect(liste()).toEqual([])
  })

  it('numéro inconnu du service : celui du client est gardé', async () => {
    vi.stubGlobal('fetch', reponse(rue))
    render(createElement(Essai))
    await taper('12 bis rue du pont de chevreuse')
    expect(liste()).toEqual(['12 bis Rue du Pont de Chevreuse78310 Coignières'])
    await taper('78310 rue du pont')
    expect(liste()).toEqual(['Rue du Pont de Chevreuse78310 Coignières'])
  })

  it('service en panne, refus ou moins de trois lettres : pas de liste, la saisie reste', async () => {
    for (const f of [vi.fn(async () => Promise.reject(new Error('panne'))), vi.fn(async () => ({ ok: false }))]) {
      vi.stubGlobal('fetch', f)
      render(createElement(Essai))
      await taper('8 rue du pont')
      expect(f).toHaveBeenCalledOnce()
      expect([liste(), champ().value]).toEqual([[], '8 rue du pont'])
      await taper('8 ')
      expect(f).toHaveBeenCalledOnce()
      cleanup()
    }
  })

  it('choix pendant une nouvelle recherche : la liste ne se rouvre pas', async () => {
    vi.stubGlobal('fetch', reponse(maison))
    render(createElement(Essai))
    await taper('8 rue du pont')
    await taper('8 rue du pont d', 50)
    fireEvent.click(screen.getByRole('option'))
    await act(async () => void (await vi.advanceTimersByTimeAsync(1000)))
    expect(liste()).toEqual([])
    expect(champ().value).toBe('8 Rue du Pont des Landes')
  })

  it('au clavier : flèche puis Entrée ; Échap ferme', async () => {
    vi.stubGlobal('fetch', reponse(maison, rue))
    render(createElement(Essai))
    await taper('8 rue du pont')
    fireEvent.keyDown(champ(), { key: 'ArrowUp' })
    fireEvent.keyDown(champ(), { key: 'Enter' })
    expect(choix).toHaveBeenCalledWith({ rue: '8 Rue du Pont de Chevreuse', codePostal: '78310', ville: 'Coignières' })
    await taper('8 rue du pont')
    fireEvent.keyDown(champ(), { key: 'Escape' })
    expect(liste()).toEqual([])
  })
})
