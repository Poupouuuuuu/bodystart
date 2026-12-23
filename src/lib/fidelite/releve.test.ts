import { expect, it } from 'vitest'
import { csvDuReleve, relevePourEcran, type Releve } from './releve'

it('export lisible par un tableur français', () => {
  const csv = csvDuReleve({
    le: '2027-12-31T23:15:00Z', comptes: 4, comptes_avec_solde: 3, solde_cents: 5725, dette_cents: 0, expire_cents: 120,
    gains: [{ mois: '2027-03', origine: 'fidelite', gagne_cents: 2000, restant_cents: 1775 }],
    bons: [{ mois: '2027-03', bon_cents: 500, canal: 'in_store', nombre: 2, montant_cents: 1000 }],
  })
  expect(csv.startsWith('\uFEFFRelevé du;2027-12-31\r\n')).toBe(true)
  expect(csv).toContain('Total des soldes (€);57,25\r\n')
  expect(csv).toContain('2027-03;Fidélité;20,00;17,75\r\n')
  expect(csv).toContain('2027-03;5,00;Boutique;2;10,00\r\n')
})

const base: Releve = { le: '2026-12-23T15:00:00Z', comptes: 3, comptes_avec_solde: 2, solde_cents: 400, dette_cents: 0, expire_cents: 0, gains: [], bons: [] }

it('écran : un bon rendu ne compte plus, un gain repris en entier n’a plus de ligne', () => {
  const r = relevePourEcran({
    ...base,
    gains: [
      { mois: '2026-12', origine: 'bonus', gagne_cents: 0, restant_cents: 0 },
      { mois: '2026-12', origine: 'fidelite', gagne_cents: 400, restant_cents: 400 },
    ],
    bons: [{ mois: '2026-12', bon_cents: 500, canal: 'in_store', nombre: 1, montant_cents: 0 }],
  })
  expect([r.bonsUtilises, r.bonsCents, r.gains.map((g) => g.origine)]).toEqual([0, 0, ['fidelite']])
})

it('écran : 3 bons de 5 € dont un rendu, 1 bon de 10 € rendu en partie', () => {
  const r = relevePourEcran({
    ...base,
    bons: [
      { mois: '2026-12', bon_cents: 500, canal: 'online', nombre: 3, montant_cents: 1000 },
      { mois: '2026-12', bon_cents: 1000, canal: 'in_store', nombre: 1, montant_cents: 400 },
    ],
  })
  expect([r.bonsUtilises, r.bonsCents]).toEqual([3, 1400])
})
