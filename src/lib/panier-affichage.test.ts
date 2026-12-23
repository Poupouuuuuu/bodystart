import { describe, expect, it } from 'vitest'
import { accrochePalier, choisirAjouts, creatineDuPanier, offreUnShaker, delaiRetrait, nomPalier, rappelModeAuPaiement } from './panier-affichage'
import type { Family } from './merchandising'
import { BODY_START_STORES } from './shopify/types'

const N = '\u00a0'

describe('nomPalier et accrochePalier', () => {
  it('échelle actuelle du métachamp', () => {
    expect(nomPalier({ type: 'cadeau', libelle: 'Crunch Bar offerte' })).toBe('Crunch Bar')
    expect(nomPalier({ type: 'livraison', libelle: 'Livraison offerte (Mondial Relay ou Colissimo)' })).toBe('Livraison')
    expect(nomPalier({ type: 'cadeau', libelle: 'Shaker offert' })).toBe('Shaker')
    expect(accrochePalier({ type: 'cadeau', libelle: 'Crunch Bar offerte' })).toBe('ta Crunch Bar offerte')
    expect(accrochePalier({ type: 'livraison', libelle: 'Livraison offerte (Mondial Relay ou Colissimo)' })).toBe('la livraison offerte')
    expect(accrochePalier({ type: 'cadeau', libelle: 'Shaker offert' })).toBe('ton shaker offert')
  })
  it('accroche du métachamp en priorité, libellé inattendu laissé tel quel', () => {
    expect(accrochePalier({ type: 'cadeau', libelle: 'Créatine offerte', accroche: 'ta créatine' })).toBe('ta créatine')
    expect(accrochePalier({ type: 'cadeau', libelle: 'Huile offerte' })).toBe('ton huile offerte')
    expect(accrochePalier({ type: 'cadeau', libelle: 'Une surprise' })).toBeNull()
    expect(nomPalier({ type: 'cadeau', libelle: 'Une surprise' })).toBe('Une surprise')
  })
})

describe('delaiRetrait', () => {
  const hours = BODY_START_STORES.find((s) => s.isActive)!.hours
  it('immédiat pendant l’ouverture seulement', () => {
    expect(delaiRetrait(hours, new Date('2027-01-12T14:00:00Z'))).toBe('Gratuit, immédiat')
    expect(delaiRetrait(hours, new Date('2027-01-12T08:00:00Z'))).toBe(`Gratuit, dès 11${N}h`)
    expect(delaiRetrait(hours, new Date('2027-01-12T20:00:00Z'))).toBe(`Gratuit, demain à 11${N}h`)
    // Samedi soir : le dimanche est fermé.
    expect(delaiRetrait(hours, new Date('2027-01-16T20:00:00Z'))).toBe(`Gratuit, lundi à 11${N}h`)
  })
  it('fermeture des fêtes prise en compte', () => {
    expect(delaiRetrait(hours, new Date('2026-12-26T13:00:00Z'))).toBe(`Gratuit, lundi 28/12 à 11${N}h`)
    // 24/12 après 16 h, 30/12 après 19 h (Digital, 22/12/2026)
    expect(delaiRetrait(hours, new Date('2026-12-24T15:30:00Z'))).toBe(`Gratuit, lundi 28/12 à 11${N}h`)
    expect(delaiRetrait(hours, new Date('2026-12-30T18:30:00Z'))).toBe(`Gratuit, samedi 02/01 à 11${N}h`)
  })
})

describe('choisirAjouts', () => {
  const a = (handle: string, family: Family, variantId: string | null = `v-${handle}`) => ({ handle, family, variantId })
  const articles = [a('creatine', 'creatine'), a('shaker', 'shaker'), a('omega', 'sante'), a('vitamine', 'sante')]
  const base = { articles, handlesPanier: new Set<string>(), famillesPanier: new Set<Family>(), cadeauxAtteints: new Set<string>() }
  const handles = (p: Partial<Parameters<typeof choisirAjouts>[0]>) => choisirAjouts({ ...base, ...p } as typeof base).map((x) => x.handle)

  it('deux articles, dans l’ordre des ventes', () => {
    expect(handles({})).toEqual(['creatine', 'shaker'])
  })
  it('jamais un article ni une famille du panier, un seul par famille', () => {
    expect(handles({ handlesPanier: new Set(['creatine']) })).toEqual(['shaker', 'omega'])
    expect(handles({ famillesPanier: new Set<Family>(['creatine', 'shaker']) })).toEqual(['omega'])
  })
  it('jamais le cadeau d’un palier atteint, ni un article à choisir', () => {
    expect(handles({ cadeauxAtteints: new Set(['v-shaker']) })).toEqual(['creatine', 'omega'])
    expect(handles({ articles: [a('whey', 'proteine', null), ...articles] })).toEqual(['creatine', 'shaker'])
  })
  it('l’article qui fait atteindre le palier passe en premier, sans doublon', () => {
    expect(handles({ premiers: [articles[1]] })).toEqual(['shaker', 'creatine'])
    expect(handles({ premiers: [articles[0], articles[2]] })).toEqual(['creatine', 'omega'])
    expect(handles({ premiers: [articles[0], articles[0], null] })).toEqual(['creatine', 'shaker'])
  })
})

describe('creatineDuPanier', () => {
  const c = { variantId: 'v-creatine' }
  const rien = new Set<string>()
  it('une protéine ou un gainer, sans créatine', () => {
    expect(creatineDuPanier(c, new Set<Family>(['proteine']), rien)).toBe(c)
    expect(creatineDuPanier(c, new Set<Family>(['gainer', 'shaker']), rien)).toBe(c)
    for (const f of [['proteine', 'creatine'], ['pack'], ['collation'], []] as Family[][]) expect(creatineDuPanier(c, new Set(f), rien)).toBeNull()
  })
  it('jamais si elle est le cadeau d’un palier atteint, ni si aucune n’est en stock', () => {
    expect(creatineDuPanier(c, new Set<Family>(['proteine']), new Set(['v-creatine']))).toBeNull()
    expect(creatineDuPanier(null, new Set<Family>(['proteine']), rien)).toBeNull()
  })
})

it('offreUnShaker : seulement un palier dont le cadeau est un shaker', () => {
  const p = (type: 'cadeau' | 'livraison', libelle: string) => ({ type, libelle })
  expect([p('cadeau', 'Shaker offert'), p('cadeau', 'Crunch Bar offerte'), p('livraison', 'Livraison offerte'), null].map(offreUnShaker)).toEqual([true, false, false, false])
})

describe('rappelModeAuPaiement', () => {
  const lu = (...a: Parameters<typeof rappelModeAuPaiement>) => rappelModeAuPaiement(...a)?.replace(/\u00a0/g, ' ') ?? null
  it('seulement quand Shopify coche un autre mode que celui du panier', () => {
    expect(lu('relais', true)).toBe('Au paiement, coche Point relais (Mondial Relay) : Colissimo est coché d’avance.')
    expect(lu('domicile', false)).toBe('Au paiement, coche Domicile (Colissimo) : le point relais est coché d’avance.')
    for (const [mode, offert] of [['relais', false], ['domicile', true], ['retrait', true], ['retrait', false], [null, true], [null, false]] as const) expect(lu(mode, offert)).toBeNull()
  })
})
