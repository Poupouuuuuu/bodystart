import { describe, expect, it } from 'vitest'
import {
  CAGNOTTE,
  choisirRegle,
  gainDeLAchat,
  niveauDuClient,
  niveauPourUnAchat,
  REGLE_ANCIENNETE,
  REGLE_PALIERS,
  regleActive,
  type Achat,
} from './regles'

const le = (iso: string) => new Date(iso)
const achat = (iso: string, euros: number): Achat => ({ le: le(iso), montantCents: Math.round(euros * 100) })

describe('choix de la règle par configuration', () => {
  it('règle du 31/10 par défaut', () => {
    expect(choisirRegle().id).toBe('anciennete-2026-10-31')
    expect(choisirRegle('', '').id).toBe('anciennete-2026-10-31')
    expect(regleActive({}).id).toBe('anciennete-2026-10-31')
  })

  it('paliers du 01/12, fenêtre glissante par défaut ou année civile', () => {
    const glissante = choisirRegle('paliers-2026-12-01')
    expect(glissante.type === 'paliers' && glissante.fenetre).toBe('glissante-12-mois')
    const civile = regleActive({ FIDELITE_REGLE: 'paliers-2026-12-01', FIDELITE_FENETRE: 'annee-civile' })
    expect(civile.type === 'paliers' && civile.fenetre).toBe('annee-civile')
    // La constante n'est pas modifiée par le choix de fenêtre.
    expect(REGLE_PALIERS.fenetre).toBe('glissante-12-mois')
  })

  it('une valeur inconnue est une erreur, jamais un repli silencieux', () => {
    expect(() => choisirRegle('paliers')).toThrow(/FIDELITE_REGLE inconnue/)
    expect(() => choisirRegle('paliers-2026-12-01', 'annuelle')).toThrow(/FIDELITE_FENETRE inconnue/)
  })

  it('règles communes du 31/10', () => {
    expect(CAGNOTTE).toEqual({
      utilisationMinCents: 100,
      plafondTicketRatio: 0.5,
      bonusCreationCents: 300,
      parrainageCents: 500,
      codesParrainBsJusquAu: '2027-03-31',
    })
  })
})

describe('règle du 31/10, contrôle à la date anniversaire (par défaut)', () => {
  const carte = le('2027-01-15T10:00:00+01:00')

  it('contrôle à la date anniversaire par défaut ; continu en option ; valeur inconnue refusée', () => {
    expect(REGLE_ANCIENNETE.maintien.controle).toBe('anniversaire')
    const continu = regleActive({ FIDELITE_MAINTIEN: 'continu' })
    expect(continu.type === 'anciennete' && continu.maintien.controle).toBe('continu')
    expect(REGLE_ANCIENNETE.maintien.controle).toBe('anniversaire')
    expect(regleActive({ FIDELITE_MAINTIEN: 'anniversaire' })).toBe(REGLE_ANCIENNETE)
    expect(() => regleActive({ FIDELITE_MAINTIEN: 'mensuel' })).toThrow(/FIDELITE_MAINTIEN inconnu/)
  })

  it('1re année : 3 %, aucun contrôle ; prochaine décision à la date anniversaire', () => {
    const etat = niveauDuClient(REGLE_ANCIENNETE, {
      carteCreeeLe: carte,
      achats: [achat('2027-02-01T12:00:00+01:00', 80)],
      maintenant: le('2027-06-01T12:00:00+02:00'),
    })
    expect(etat.tauxBp).toBe(300)
    expect(etat.montantFenetreCents).toBe(8000)
    expect(etat.prochain).toEqual({ niveau: REGLE_ANCIENNETE.niveaux[1], manqueCents: 12000, le: '2028-01-15' })
    expect(etat.maintien).toEqual({ requisCents: 20000, manqueCents: 12000, niveauPerdu: false })
  })

  it('à la date anniversaire, 200 € sur l’année de carte écoulée : 4 % pour toute l’année', () => {
    const achats = [achat('2027-06-01T12:00:00+02:00', 250)]
    const anniversaire = niveauDuClient(REGLE_ANCIENNETE, { carteCreeeLe: carte, achats, maintenant: le('2028-01-15T09:00:00+01:00') })
    expect(anniversaire.tauxBp).toBe(400)
    expect(anniversaire.prochain).toEqual({ niveau: REGLE_ANCIENNETE.niveaux[2], manqueCents: 20000, le: '2029-01-15' })
    // L'achat de juin 2027 sort des 12 derniers mois en juin 2028 : le taux ne bouge pas en cours d'année.
    const juillet = niveauDuClient(REGLE_ANCIENNETE, { carteCreeeLe: carte, achats, maintenant: le('2028-07-01T12:00:00+02:00') })
    expect(juillet.tauxBp).toBe(400)
    expect(juillet.maintien?.niveauPerdu).toBe(false)
  })

  it('moins de 200 € sur l’année écoulée : 3 % jusqu’à l’anniversaire suivant, même en rachetant', () => {
    const achats = [achat('2027-06-01T12:00:00+02:00', 150), achat('2028-02-01T12:00:00+01:00', 60)]
    const etat = niveauDuClient(REGLE_ANCIENNETE, { carteCreeeLe: carte, achats, maintenant: le('2028-02-02T12:00:00+01:00') })
    expect(etat.tauxBp).toBe(300)
    expect(etat.maintien).toEqual({ requisCents: 20000, manqueCents: 14000, niveauPerdu: true })
    // À l'anniversaire suivant, chaque année repart de l'ancienneté : 5 % si 200 € dans l'année.
    expect(etat.prochain).toEqual({ niveau: REGLE_ANCIENNETE.niveaux[2], manqueCents: 14000, le: '2029-01-15' })
  })

  it('l’achat fait le jour anniversaire compte pour l’année suivante', () => {
    const etat = niveauDuClient(REGLE_ANCIENNETE, {
      carteCreeeLe: carte,
      achats: [achat('2028-01-15T08:00:00+01:00', 250)],
      maintenant: le('2028-01-15T18:00:00+01:00'),
    })
    expect(etat.tauxBp).toBe(300)
    expect(etat.maintien?.niveauPerdu).toBe(true)
    expect(etat.montantFenetreCents).toBe(25000)
  })

  it('dès la 3e année : 5 %, ou 4 % si l’année écoulée manque ; plafond à 5 %', () => {
    const base = { carteCreeeLe: carte, maintenant: le('2029-02-01T12:00:00+01:00') }
    const plein = niveauDuClient(REGLE_ANCIENNETE, { ...base, achats: [achat('2028-09-01T12:00:00+02:00', 300)] })
    expect(plein.tauxBp).toBe(500)
    expect(plein.prochain).toBeNull()
    expect(plein.maintien).toEqual({ requisCents: 20000, manqueCents: 20000, niveauPerdu: false })
    const manque = niveauDuClient(REGLE_ANCIENNETE, { ...base, achats: [achat('2028-09-01T12:00:00+02:00', 100)] })
    expect(manque.tauxBp).toBe(400)
    expect(manque.prochain).toEqual({ niveau: REGLE_ANCIENNETE.niveaux[2], manqueCents: 20000, le: '2030-01-15' })
  })

  it('carte créée un 29 février : anniversaire au 28 février les autres années', () => {
    const etat = niveauDuClient(REGLE_ANCIENNETE, {
      carteCreeeLe: le('2028-02-29T12:00:00+01:00'),
      achats: [achat('2028-06-01T12:00:00+02:00', 200)],
      maintenant: le('2029-02-28T09:00:00+01:00'),
    })
    expect(etat.tauxBp).toBe(400)
    expect(etat.prochain?.le).toBe('2030-02-28')
  })

  it('taux d’un achat le jour anniversaire : le nouveau taux', () => {
    const entree = { carteCreeeLe: carte, achats: [achat('2027-06-01T12:00:00+02:00', 250)] }
    expect(niveauPourUnAchat(REGLE_ANCIENNETE, achat('2028-01-14T18:00:00+01:00', 50), entree).tauxBp).toBe(300)
    expect(niveauPourUnAchat(REGLE_ANCIENNETE, achat('2028-01-15T10:00:00+01:00', 50), entree).tauxBp).toBe(400)
  })
})

describe('règle du 31/10, contrôle continu (option FIDELITE_MAINTIEN=continu)', () => {
  const carte = le('2027-01-15T10:00:00+01:00')
  const CONTINU = choisirRegle(undefined, undefined, 'continu')

  it('1re année : 3 %, prochain niveau à la date anniversaire', () => {
    const etat = niveauDuClient(CONTINU, {
      carteCreeeLe: carte,
      achats: [achat('2027-02-01T12:00:00+01:00', 80)],
      maintenant: le('2027-06-01T12:00:00+02:00'),
    })
    expect(etat.niveau.id).toBe('annee-1')
    expect(etat.tauxBp).toBe(300)
    expect(etat.prochain).toEqual({ niveau: REGLE_ANCIENNETE.niveaux[1], manqueCents: null, le: '2028-01-15' })
    expect(etat.maintien).toEqual({ requisCents: 20000, manqueCents: 12000, niveauPerdu: false })
  })

  it('dès 12 mois avec 200 € sur 12 mois : 4 %', () => {
    const etat = niveauDuClient(CONTINU, {
      carteCreeeLe: carte,
      achats: [achat('2027-06-01T12:00:00+02:00', 250)],
      maintenant: le('2028-01-15T09:00:00+01:00'),
    })
    expect(etat.niveau.id).toBe('annee-2')
    expect(etat.tauxBp).toBe(400)
    expect(etat.prochain?.le).toBe('2029-01-15')
    expect(etat.maintien?.niveauPerdu).toBe(false)
  })

  it('la veille de l’anniversaire : encore 3 %', () => {
    const etat = niveauDuClient(CONTINU, {
      carteCreeeLe: carte,
      achats: [achat('2027-06-01T12:00:00+02:00', 250)],
      maintenant: le('2028-01-14T23:00:00+01:00'),
    })
    expect(etat.tauxBp).toBe(300)
  })

  it('moins de 200 € sur 12 mois : redescend d’un niveau, puis le retrouve dès le seuil repassé', () => {
    const achats = [achat('2027-06-01T12:00:00+02:00', 150)]
    const perdu = niveauDuClient(CONTINU, { carteCreeeLe: carte, achats, maintenant: le('2028-01-20T12:00:00+01:00') })
    expect(perdu.niveau.id).toBe('annee-1')
    expect(perdu.tauxBp).toBe(300)
    expect(perdu.maintien).toEqual({ requisCents: 20000, manqueCents: 5000, niveauPerdu: true })
    expect(perdu.prochain).toEqual({ niveau: REGLE_ANCIENNETE.niveaux[1], manqueCents: 5000, le: null })

    const retrouve = niveauDuClient(CONTINU, {
      carteCreeeLe: carte,
      achats: [...achats, achat('2028-02-01T12:00:00+01:00', 60)],
      maintenant: le('2028-02-02T12:00:00+01:00'),
    })
    expect(retrouve.tauxBp).toBe(400)
  })

  it('dès 24 mois : 5 %, ou 4 % si le maintien manque ; plafond à 5 %', () => {
    const base = { carteCreeeLe: carte, maintenant: le('2029-02-01T12:00:00+01:00') }
    const plein = niveauDuClient(CONTINU, { ...base, achats: [achat('2028-09-01T12:00:00+02:00', 300)] })
    expect(plein.tauxBp).toBe(500)
    expect(plein.prochain).toBeNull()
    const manque = niveauDuClient(CONTINU, { ...base, achats: [achat('2028-09-01T12:00:00+02:00', 100)] })
    expect(manque.tauxBp).toBe(400)
    expect(manque.prochain).toEqual({ niveau: REGLE_ANCIENNETE.niveaux[2], manqueCents: 10000, le: null })
    const tresAncien = niveauDuClient(CONTINU, {
      carteCreeeLe: carte,
      achats: [achat('2035-03-01T12:00:00+01:00', 500)],
      maintenant: le('2035-06-01T12:00:00+02:00'),
    })
    expect(tresAncien.tauxBp).toBe(500)
  })

  it('fenêtre de 12 mois : un achat sort de la fenêtre le jour de son anniversaire', () => {
    const achats = [achat('2027-06-01T12:00:00+02:00', 250)]
    const dedans = niveauDuClient(CONTINU, { carteCreeeLe: carte, achats, maintenant: le('2028-05-31T20:00:00+02:00') })
    expect(dedans.montantFenetreCents).toBe(25000)
    const dehors = niveauDuClient(CONTINU, { carteCreeeLe: carte, achats, maintenant: le('2028-06-01T08:00:00+02:00') })
    expect(dehors.montantFenetreCents).toBe(0)
    expect(dehors.tauxBp).toBe(300)
  })

  it('ignore les achats postérieurs à l’instant évalué et les montants négatifs', () => {
    const etat = niveauDuClient(CONTINU, {
      carteCreeeLe: carte,
      achats: [achat('2028-01-10T12:00:00+01:00', 150), achat('2028-01-30T12:00:00+01:00', 500), { le: le('2028-01-11T12:00:00+01:00'), montantCents: -9000 }],
      maintenant: le('2028-01-20T12:00:00+01:00'),
    })
    expect(etat.montantFenetreCents).toBe(15000)
    expect(etat.tauxBp).toBe(300)
  })

  it('taux posé à la main : un minimum, jamais une baisse', () => {
    const anneeUn = niveauDuClient(CONTINU, { carteCreeeLe: carte, achats: [], tauxMinimumBp: 400, maintenant: le('2027-03-01T12:00:00+01:00') })
    expect(anneeUn.niveau.id).toBe('annee-1')
    expect(anneeUn.tauxBp).toBe(400)
    expect(anneeUn.tauxMinimumApplique).toBe(true)
    const anneeTrois = niveauDuClient(CONTINU, {
      carteCreeeLe: carte,
      achats: [achat('2028-09-01T12:00:00+02:00', 300)],
      tauxMinimumBp: 400,
      maintenant: le('2029-02-01T12:00:00+01:00'),
    })
    expect(anneeTrois.tauxBp).toBe(500)
    expect(anneeTrois.tauxMinimumApplique).toBe(false)
  })
})

describe('proposition du 01/12 : paliers selon le montant d’achats', () => {
  const carte = le('2026-10-01T10:00:00+02:00')
  const civile = choisirRegle('paliers-2026-12-01', 'annee-civile')

  it('Bronze dès la création', () => {
    const etat = niveauDuClient(REGLE_PALIERS, { carteCreeeLe: carte, achats: [], maintenant: le('2027-01-10T12:00:00+01:00') })
    expect(etat.niveau.id).toBe('bronze')
    expect(etat.tauxBp).toBe(300)
    expect(etat.prochain).toEqual({ niveau: REGLE_PALIERS.niveaux[1], manqueCents: 30000, le: null })
    expect(etat.maintien).toBeNull()
  })

  it('monte dès que le seuil est atteint (seuil compris)', () => {
    const etat = niveauDuClient(REGLE_PALIERS, {
      carteCreeeLe: carte,
      achats: [achat('2027-03-01T12:00:00+01:00', 200), achat('2027-05-01T12:00:00+02:00', 100)],
      maintenant: le('2027-05-02T12:00:00+02:00'),
    })
    expect(etat.niveau.id).toBe('argent')
    expect(etat.tauxBp).toBe(400)
    expect(etat.prochain).toEqual({ niveau: REGLE_PALIERS.niveaux[2], manqueCents: 30000, le: null })
  })

  it('jamais de descente en cours d’année, révision au 1er janvier sur l’année écoulée', () => {
    const achats = [achat('2026-11-01T12:00:00+01:00', 200), achat('2027-02-01T12:00:00+01:00', 150)]
    const fevrier = niveauDuClient(REGLE_PALIERS, { carteCreeeLe: carte, achats, maintenant: le('2027-02-02T12:00:00+01:00') })
    expect(fevrier.niveau.id).toBe('argent')
    const novembre = niveauDuClient(REGLE_PALIERS, { carteCreeeLe: carte, achats, maintenant: le('2027-11-15T12:00:00+01:00') })
    expect(novembre.niveau.id).toBe('argent')
    expect(novembre.montantFenetreCents).toBe(15000)
    expect(novembre.prochain?.manqueCents).toBe(45000)
    const janvier = niveauDuClient(REGLE_PALIERS, { carteCreeeLe: carte, achats, maintenant: le('2028-01-10T12:00:00+01:00') })
    expect(janvier.niveau.id).toBe('bronze')
  })

  it('la révision du 1er janvier garde le niveau mérité l’année écoulée', () => {
    const etat = niveauDuClient(REGLE_PALIERS, {
      carteCreeeLe: carte,
      achats: [achat('2027-02-15T12:00:00+01:00', 700)],
      maintenant: le('2028-03-01T12:00:00+01:00'),
    })
    expect(etat.montantFenetreCents).toBe(0)
    expect(etat.niveau.id).toBe('or')
    expect(etat.tauxBp).toBe(500)
  })

  it('Diamant : 5 % avec ses avantages, pas de niveau au-dessus', () => {
    const etat = niveauDuClient(REGLE_PALIERS, {
      carteCreeeLe: carte,
      achats: [achat('2027-04-01T12:00:00+02:00', 1200)],
      maintenant: le('2027-04-02T12:00:00+02:00'),
    })
    expect(etat.niveau.id).toBe('diamant')
    expect(etat.tauxBp).toBe(500)
    expect(etat.niveau.avantages).toEqual(['cadeau-annuel', 'acces-anticipe-7-jours'])
    expect(etat.prochain).toBeNull()
  })

  it('fenêtre glissante ou année civile : décembre compte ou non pour janvier', () => {
    const achats = [achat('2027-12-20T12:00:00+01:00', 250), achat('2028-01-05T12:00:00+01:00', 100)]
    const maintenant = le('2028-01-06T12:00:00+01:00')
    expect(niveauDuClient(REGLE_PALIERS, { carteCreeeLe: carte, achats, maintenant }).niveau.id).toBe('argent')
    const enCivile = niveauDuClient(civile, { carteCreeeLe: carte, achats, maintenant })
    expect(enCivile.niveau.id).toBe('bronze')
    expect(enCivile.montantFenetreCents).toBe(10000)
  })

  it('année civile : le niveau monte avec le cumul de l’année', () => {
    const etat = niveauDuClient(civile, {
      carteCreeeLe: carte,
      achats: [achat('2028-01-05T12:00:00+01:00', 400), achat('2028-06-05T12:00:00+02:00', 250)],
      maintenant: le('2028-06-06T12:00:00+02:00'),
    })
    expect(etat.niveau.id).toBe('or')
  })
})

describe('taux d’un achat et cagnotte gagnée', () => {
  it('l’achat qui franchit un seuil est crédité à l’ancien taux', () => {
    const historique = [achat('2027-03-01T12:00:00+01:00', 250)]
    const nouvel = achat('2027-04-01T12:00:00+02:00', 100)
    const entree = { carteCreeeLe: le('2027-01-02T10:00:00+01:00'), achats: [...historique, nouvel] }
    expect(niveauPourUnAchat(REGLE_PALIERS, nouvel, entree).tauxBp).toBe(300)
    expect(niveauDuClient(REGLE_PALIERS, { ...entree, maintenant: le('2027-04-01T13:00:00+02:00') }).tauxBp).toBe(400)
  })

  it('arrondi au centime inférieur, rien sur un montant nul ou négatif', () => {
    expect(gainDeLAchat(9999, 300)).toBe(299)
    expect(gainDeLAchat(10000, 500)).toBe(500)
    expect(gainDeLAchat(0, 300)).toBe(0)
    expect(gainDeLAchat(-500, 300)).toBe(0)
    expect(gainDeLAchat(10000, 0)).toBe(0)
  })
})
