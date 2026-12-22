import { expect, it } from 'vitest'
import { csvDuReleve } from './releve'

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
