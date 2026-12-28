import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { attributsRetrait, estEnRetrait, modeAPoser, modeVoulu, sansAncienRelais } from './retrait'

describe('retrait coché dans le panier', () => {
  it('se relit, et se décoche', () => {
    expect(estEnRetrait(attributsRetrait(true, 'gid://1'))).toBe(true)
    expect(attributsRetrait(true, 'gid://1')).toEqual([{ key: '__click_and_collect', value: 'true' }, { key: 'pickup_location_id', value: 'gid://1' }])
    expect(estEnRetrait(attributsRetrait(false, 'gid://1'))).toBe(false)
    expect(attributsRetrait(false, 'gid://1')[1].value).toBe('')
    expect(estEnRetrait(null)).toBe(false)
  })
  it('onglet voulu : retrait coché, sinon relais si l’adresse est connue, jamais pour une carte cadeau seule', () => {
    const p = { retrait: false, carteSeule: false, relais: false }
    expect(modeVoulu(p)).toBe('SHIPPING')
    expect(modeVoulu({ ...p, relais: true })).toBe('PICKUP_POINT')
    expect(modeVoulu({ ...p, relais: true, retrait: true })).toBe('PICK_UP')
    expect(modeVoulu({ retrait: true, carteSeule: true, relais: true })).toBe('SHIPPING')
  })
  it('rien à poser quand l’onglet est déjà bon', () => {
    expect([modeAPoser(null, 'SHIPPING'), modeAPoser([], 'SHIPPING'), modeAPoser(['SHIPPING'], 'SHIPPING'), modeAPoser(['PICK_UP'], 'PICK_UP'), modeAPoser(['PICKUP_POINT'], 'PICKUP_POINT')]).toEqual([null, null, null, null, null])
    expect(modeAPoser(null, 'PICK_UP')).toBe('PICK_UP')
    expect(modeAPoser(['PICK_UP'], 'SHIPPING')).toBe('SHIPPING')
    expect(modeAPoser(['PICKUP_POINT'], 'SHIPPING')).toBe('SHIPPING')
    expect(modeAPoser(['SHIPPING'], 'PICKUP_POINT')).toBe('PICKUP_POINT')
  })
  it('ancien point relais retiré d’un panier enregistré, le reste gardé', () => {
    const source = { key: 'source', value: 'guide-conseil' }
    expect(sansAncienRelais([source, { key: '_reception', value: 'point relais' }, { key: 'Point relais Mondial Relay', value: 'FR-1' }, { key: 'Point relais (adresse)', value: 'x' }])).toEqual([source])
    expect(sansAncienRelais([source])).toBeNull()
  })
})

describe('anciens tarifs', () => {
  it('aucun « 85 € », « 4,90 € » ou « 6,90 € » de livraison ne reste dans le site', () => {
    const lignes = (motif: string) => {
      try {
        return execFileSync('grep', ['-rnE', motif, 'src', '--include=*.ts', '--include=*.tsx', '--exclude=*.test.ts', '--exclude=*.test.tsx'], { encoding: 'utf8' }).trim().split('\n')
      } catch {
        return [] // rien trouvé
      }
    }
    expect(lignes('(dès|de|sous) 85(\\\\u00a0|&nbsp;|.)?€')).toEqual([])
    expect(lignes('([Rr]ela(is|y)|[Cc]olissimo|[Dd]omicile|[Ll]ivraison)[^|]{0,60}[^0-9](4,90|6,90)').filter((l) => !/content\/blog/.test(l))).toEqual([])
    expect(lignes('[Oo]n (choisit|prend(ra)?) le plus proche|Point relais Mondial Relay\'|mondialRelay').filter((l) => !/lib\/retrait\.ts/.test(l))).toEqual([])
  })
})
