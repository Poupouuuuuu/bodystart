import { jourDeDepart } from './arrivee'
import { describe, it, expect } from 'vitest'
import {
  BANDEAUX_ANNONCE,
  OFFRE_BOUTIQUE,
  offreBoutiqueActive,
  JOURS_SPECIAUX,
  dateDeParis,
  datesLimitesActives,
  decalerDate,
  envoiFetesActif,
  estJourFerme,
  horairesFetesActifs,
  resumeFetesActif,
  RESUMES_FETES,
  horairesSpeciauxJsonLd,
  joursSpeciauxAVenir,
  periodesAnnonce,
} from './fermetures'
import {
  annoncesDansLesSaisons,
  contraste,
  lireSaison,
  periodeActive,
  periodeDuTheme,
  periodeServeur,
  prochainChangement,
  cssSaison,
  type PeriodeSaison,
} from './saison'
import { statutOuverture } from './store-hours'
import { BODY_START_STORES } from './shopify/types'

const HOURS = BODY_START_STORES[0].hours

describe('fermetures exceptionnelles', () => {
  it('11/11/2026 fermé, bandeau du 10/11 au 11/11 23 h 59 59 à Paris', () => {
    const f = JOURS_SPECIAUX.find((x) => x.date === '2026-11-11')!
    expect(f.libelle).toBe('mercredi 11 novembre')
    expect(f.horaires).toBeNull()
    const b = BANDEAUX_ANNONCE[0]
    expect(b.au).toBe('2026-11-11T22:59:59.000Z')
    expect(b.lien).toBe('/livraison')
    expect(b.texte).toBe(
      'Boutique fermée exceptionnellement le mercredi 11 novembre · Commandes Click & Collect prêtes jeudi 12/11 dès 11 h'
    )
    expect(b.texte).not.toMatch(/[–—]/)
  })

  it('dates de Paris et calendrier', () => {
    expect(dateDeParis(new Date('2026-11-10T23:30:00Z'))).toBe('2026-11-11')
    expect(dateDeParis(new Date('2026-11-11T22:59:59Z'))).toBe('2026-11-11')
    expect(dateDeParis(new Date('2026-11-11T23:00:00Z'))).toBe('2026-11-12')
    expect(decalerDate('2026-11-30', 1)).toBe('2026-12-01')
    expect(estJourFerme('2026-11-11')).toBe(true)
    expect(estJourFerme('2026-11-12')).toBe(false)
  })

  it('bandeau : thème annonce, prioritaire, puis plus rien après le 11/11 23 h 59 59 à Paris', () => {
    const bw: PeriodeSaison = {
      theme: 'black-week', du: '2026-11-01T00:00:00.000Z', au: '2026-11-30T22:59:59.000Z', texte: 'BW', lien: null,
      accent: '#111111', accent2: '#F2C200', texteSurAccent: '#FFFFFF', decor: null,
    }
    const onze = periodesAnnonce().slice(0, 1)
    const periodes = [bw, ...onze]
    expect(periodeActive(onze, new Date('2026-11-10T10:45:00Z'))?.theme).toBe('annonce')
    expect(periodeActive(periodes, new Date('2026-11-11T12:00:00Z'))?.theme).toBe('annonce')
    expect(periodeActive(periodes, new Date('2026-11-11T23:00:00Z'))?.theme).toBe('black-week')
    expect(periodeActive(onze, new Date('2026-11-11T23:00:00Z'))).toBeNull()
    // Le header rebascule seul à la fin du bandeau
    expect(prochainChangement(onze, new Date('2026-11-11T12:00:00Z'))?.toISOString()).toBe('2026-11-11T23:00:00.000Z')
    const annonce = onze[0]
    expect([annonce.accent, annonce.texteSurAccent, annonce.decor]).toEqual(['#EEF4EC', '#2D5A2D', null])
    expect(contraste(annonce.accent, annonce.texteSurAccent)).toBeGreaterThan(7)
    // Ni badges ni soulignés recolorés
    expect(cssSaison(annonce)).toBe('')
  })

  it('statut : fermé le 11/11, ouvre jeudi à 11 h', () => {
    const nbsp = ' '
    // Mardi 10/11, 20 h à Paris : la réouverture saute le mercredi
    expect(statutOuverture(HOURS, new Date('2026-11-10T19:00:00Z')).libelle).toBe(`Fermé, ouvre jeudi 12/11 à 11${nbsp}h`)
    // Mercredi 11/11, 14 h à Paris
    expect(statutOuverture(HOURS, new Date('2026-11-11T13:00:00Z'))).toEqual({ ouvert: false, libelle: `Fermé, ouvre demain à 11${nbsp}h` })
    // Jeudi 12/11, 14 h : ouvert
    expect(statutOuverture(HOURS, new Date('2026-11-12T13:00:00Z')).ouvert).toBe(true)
    // Mercredi suivant (18/11) : ouvert comme d'habitude
    expect(statutOuverture(HOURS, new Date('2026-11-18T13:00:00Z')).ouvert).toBe(true)
  })

  it('16/11/2026 : annonce des coffrets (metafield) et fermeture passée (code), même thème, chacune à sa date', () => {
    // Valeur du metafield bodystart.saison posée par l'Agent Digital le 16/11/2026
    const coffrets = lireSaison({
      periodes: [
        {
          theme: 'annonce',
          du: '2026-11-16T23:00:00Z',
          au: '2026-11-22T22:59:59Z',
          bandeau: { texte: '🎁 Coffrets de Noël prêts à offrir · Retrait immédiat en boutique', lien: '/coffrets-noel' },
          couleurs: { accent: '#C62828', accent_2: '#1B5E20' },
          decor: null,
        },
      ],
    })
    expect(coffrets).toHaveLength(1)
    expect([coffrets[0].texteSurAccent, coffrets[0].decor]).toEqual(['#FFFFFF', null])
    const periodes = [...periodesAnnonce().slice(0, 1), ...coffrets].sort((a, b) => a.du.localeCompare(b.du))
    const le17 = new Date('2026-11-17T08:00:00Z')
    expect(periodeActive(periodes, le17)?.lien).toBe('/coffrets-noel')
    // Le bandeau prend la période du thème en cours, pas la première « annonce » de la liste
    expect(periodeDuTheme(periodes, 'annonce', le17)?.lien).toBe('/coffrets-noel')
    expect(periodeDuTheme(periodes, 'annonce', new Date('2026-11-11T08:00:00Z'))?.lien).toBe('/livraison')
    // Aperçu ?saison=annonce le 16/11 : l'annonce à venir, pas la fermeture passée
    expect(periodeServeur(periodes, new Date('2026-11-16T08:00:00Z'), 'annonce')?.lien).toBe('/coffrets-noel')
    expect(periodeDuTheme(periodes, null, le17)).toBeNull()
  })

  it('JSON-LD et /stores : seulement les jours spéciaux du jour ou à venir', () => {
    expect(horairesSpeciauxJsonLd(new Date('2026-11-10T10:00:00Z'))[0]).toEqual(
      { '@type': 'OpeningHoursSpecification', validFrom: '2026-11-11', validThrough: '2026-11-11', opens: '00:00', closes: '00:00' }
    )
    expect(joursSpeciauxAVenir(new Date('2026-11-11T22:00:00Z')).map((f) => f.date)[0]).toBe('2026-11-11')
    expect(horairesSpeciauxJsonLd(new Date('2026-11-11T23:30:00Z')).map((x) => x.validFrom)).not.toContain('2026-11-11')
  })
})

// Fêtes 2026 : décisions de l'utilisateur du 02/12/2026, demande de Digital du 08/12.
const NOEL = lireSaison({
  periodes: [
    {
      theme: 'noel',
      du: '2026-11-28T23:00:00Z',
      au: '2026-12-24T22:59:59Z',
      bandeau: { texte: '🎁 Coffrets de Noël prêts à offrir · Retrait immédiat en boutique', lien: '/coffrets-noel' },
      couleurs: { accent: '#C62828', accent_2: '#1B5E20' },
      decor: 'noel',
    },
  ],
})
const SAISON_FETES = [...annoncesDansLesSaisons(periodesAnnonce(), NOEL), ...NOEL].sort((a, b) => a.du.localeCompare(b.du))
const a = (iso: string) => periodeActive(SAISON_FETES, new Date(iso))

describe('fêtes 2026 : bandeaux', () => {
  it('pendant Noël, le bandeau des dates limites garde le décor et les couleurs de Noël', () => {
    const le10 = a('2026-12-10T10:00:00Z')
    expect(le10?.theme).toBe('noel')
    expect(le10?.decor).toBe('noel')
    expect(le10?.accent).toBe('#C62828')
    expect(le10?.texte).toBe("Commande avant le 17/12 midi en relais, le 18/12 midi en Colissimo, ou retire en boutique jusqu'au 24/12 à 16\u00a0h.")
    expect(le10?.lien).toBe('/livraison#noel')
  })

  it('les bandeaux ne citent que les dates encore à venir', () => {
    expect(a('2026-12-17T11:30:00Z')?.texte).toMatch(/^Commande avant le 18\/12 midi en Colissimo/)
    expect(a('2026-12-20T11:30:00Z')?.texte).toMatch(/^Pour Noël, retire ta commande en boutique jusqu'au jeudi 24\/12/)
  })

  it('24/12 à 16 h : fermeture, toujours en décor de Noël jusqu’à minuit, puis bandeau sobre', () => {
    expect(a('2026-12-24T14:59:00Z')?.lien).toBe('/livraison#noel')
    const soir = a('2026-12-24T15:00:00Z')
    expect(soir?.theme).toBe('noel')
    expect(soir?.texte).toMatch(/^Boutique fermée jusqu'au lundi 28\/12 à 11/)
    const le25 = a('2026-12-25T10:00:00Z')
    expect(le25?.theme).toBe('annonce')
    expect(le25?.decor).toBeNull()
    expect(le25?.texte).toBe(soir?.texte)
    // Offre en boutique du 28 au 30/12 : annoncée le dimanche 27, puis en cours, à l'heure pile.
    expect(a('2026-12-26T22:59:00Z')?.texte).toBe(soir?.texte)
    for (const t of ['2026-12-26T23:00:00Z', '2026-12-28T09:59:00Z']) expect(a(t)?.texte).toBe('Lundi, on rouvre\u00a0: du 28 au 30/12 en boutique, un cadeau au choix dès 100\u00a0€ de compléments.')
    for (const t of ['2026-12-28T10:00:00Z', '2026-12-30T17:59:00Z']) {
      expect(a(t)?.texte).toBe("Jusqu'au 30/12 en boutique\u00a0: un cadeau au choix dès 100\u00a0€ de compléments. 30 cadeaux, tant qu'il en reste.")
      expect(a(t)?.cle).toBe('cadeaux-28-12')
    }
    for (const t of ['2026-12-30T18:00:00Z', '2026-12-31T10:00:00Z', '2027-01-02T10:00:00Z', '2027-01-03T22:59:59Z']) {
      expect(a(t)?.texte).toBe("Boutique fermée jusqu'au lundi 04/01 à 11\u00a0h. Le site reste ouvert\u00a0: les commandes partent le lundi 4.")
    }
    expect(a('2027-01-03T23:00:00Z')).toBeNull()
  })

  it('conditions de l’offre sur /stores : mêmes dates que les bandeaux', () => {
    const v = (t: string) => offreBoutiqueActive(new Date(t))
    expect([v('2026-12-26T22:59:59Z'), v('2026-12-26T23:00:00Z'), v('2026-12-28T09:59:59.500Z'), v('2026-12-30T17:59:59Z'), v('2026-12-30T18:00:00Z')]).toEqual([false, true, true, true, false])
  })

  it('aucun tiret long dans les textes', () => {
    expect(JSON.stringify(OFFRE_BOUTIQUE)).not.toMatch(/[–—]/)
    for (const b of BANDEAUX_ANNONCE) expect(b.texte).not.toMatch(/[–—]/)
  })
})

describe('fêtes 2026 : statut, JSON-LD, dates limites, horaires', () => {
  it('24/12 : ouvert de 11 h à 16 h, puis fermé jusqu’au lundi 28', () => {
    expect(statutOuverture(HOURS, new Date('2026-12-24T09:00:00Z')).libelle).toBe('Fermé, ouvre à 11\u00a0h')
    expect(statutOuverture(HOURS, new Date('2026-12-24T14:30:00Z')).ouvert).toBe(true)
    expect(statutOuverture(HOURS, new Date('2026-12-24T15:30:00Z')).libelle).toBe('Fermé, ouvre lundi 28/12 à 11\u00a0h')
    expect(statutOuverture(HOURS, new Date('2026-12-26T13:00:00Z')).ouvert).toBe(false)
    expect(statutOuverture(HOURS, new Date('2026-12-30T19:00:00Z')).libelle).toBe('Fermé, ouvre lundi 04/01 à 11\u00a0h')
    expect(statutOuverture(HOURS, new Date('2027-01-02T13:00:00Z'))).toEqual({ ouvert: false, libelle: 'Fermé, ouvre lundi 04/01 à 11\u00a0h' })
    expect(statutOuverture(HOURS, new Date('2027-01-03T13:00:00Z')).libelle).toBe('Fermé, ouvre demain à 11\u00a0h')
    expect(statutOuverture(HOURS, new Date('2027-01-04T10:30:00Z')).ouvert).toBe(true)
    // Le samedi suivant : ouvert comme d'habitude
    expect(statutOuverture(HOURS, new Date('2027-01-09T13:00:00Z')).ouvert).toBe(true)
    expect(estJourFerme('2026-12-24')).toBe(false)
    expect(estJourFerme('2027-01-01')).toBe(true)
  })

  it('JSON-LD : 24/12 de 11 h à 16 h, fermé les 25, 26, 31/12, 01/01 et 02/01', () => {
    const j = horairesSpeciauxJsonLd(new Date('2026-12-08T10:00:00Z'))
    expect(j.map((x) => [x.validFrom, x.opens, x.closes])).toEqual([
      ['2026-12-24', '11:00', '16:00'],
      ['2026-12-25', '00:00', '00:00'],
      ['2026-12-26', '00:00', '00:00'],
      ['2026-12-31', '00:00', '00:00'],
      ['2027-01-01', '00:00', '00:00'],
      ['2027-01-02', '00:00', '00:00'],
    ])
    expect(horairesSpeciauxJsonLd(new Date('2027-01-02T22:59:00Z'))).toHaveLength(1)
    expect(horairesSpeciauxJsonLd(new Date('2027-01-02T23:00:00Z'))).toEqual([])
  })

  it('dates limites : retirées une par une, plus rien après le 24/12 à 16 h', () => {
    expect(datesLimitesActives(new Date('2026-12-10T10:00:00Z')).map((l) => l.mode)).toEqual(['Point relais', 'Colissimo', 'Retrait en boutique'])
    expect(datesLimitesActives(new Date('2026-12-17T11:30:00Z')).map((l) => l.mode)).toEqual(['Colissimo', 'Retrait en boutique'])
    expect(datesLimitesActives(new Date('2026-12-24T15:00:01Z'))).toEqual([])
  })

  it('envoi des commandes : chaque phrase retirée seule ; horaires des fêtes jusqu’au 03/01 au soir', () => {
    const noel = 'Les commandes du site passées du 24/12 après-midi au 27/12 partent le lundi 28/12.'
    const an = 'Les commandes passées du 30/12 après-midi au 03/01 partent le lundi 04/01.'
    expect(envoiFetesActif(new Date('2026-12-27T22:59:00Z'))).toBe(`${noel} ${an}`)
    expect(envoiFetesActif(new Date('2026-12-27T23:00:01Z'))).toBe(an)
    expect(envoiFetesActif(new Date('2027-01-03T22:59:00Z'))).toBe(an)
    expect(envoiFetesActif(new Date('2027-01-03T23:00:01Z'))).toBeNull()
    // Même règle que la date estimée des fiches (lib/arrivee).
    const heures = BODY_START_STORES[0].hours
    expect(['2026-12-30T10:30:00Z', '2026-12-30T11:30:00Z', '2027-01-02T09:00:00Z', '2027-01-03T20:00:00Z', '2027-01-04T10:30:00Z'].map((d) => jourDeDepart(heures, new Date(d)))).toEqual(['2026-12-30', '2027-01-04', '2027-01-04', '2027-01-04', '2027-01-04'])
    expect(horairesFetesActifs(new Date('2027-01-03T22:59:00Z'))?.lignes).toHaveLength(3)
    expect(horairesFetesActifs(new Date('2027-01-03T23:00:01Z'))).toBeNull()
  })

  it('pied de page : tous les jours fermés et le 24/12, puis seulement les dates à venir', () => {
    const lire = (iso: string) => resumeFetesActif(new Date(iso))?.replace(/\u00a0/g, ' ') ?? null
    expect(lire('2026-12-22T10:00:00Z')).toBe("Fêtes : fermé du 25 au 27/12, le 31/12 et le 01/01 ; le 24/12 jusqu'à 16 h, horaires ici")
    expect(lire('2026-12-24T14:59:00Z')).toMatch(/le 24\/12 jusqu'à 16 h/)
    expect(lire('2026-12-24T15:00:01Z')).toBe("Fêtes : fermé jusqu'au 27/12, le 31/12 et le 01/01, horaires ici")
    for (const t of ['2026-12-28T10:00:00Z', '2027-01-03T22:59:00Z']) expect(lire(t)).toBe('Fermé du 31 décembre au 3 janvier, réouverture lundi 4 janvier à 11 h')
    expect(lire('2027-01-03T23:00:01Z')).toBeNull()
    for (const r of RESUMES_FETES) expect(r.texte).not.toMatch(/[–—]/)
  })
})

