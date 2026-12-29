// ============================================================
// Jours spéciaux de la boutique (source unique)
// ============================================================
// La règle générale ne change pas : ouvert du lundi au samedi, 11 h à 19 h,
// jours fériés compris (store-info, BODY_START_STORES). Ici, seulement les
// exceptions décidées par la direction (heure de Paris) :
// - jours fermés ou à horaires réduits : statut « ouvert / fermé » de /stores
//   et /conseil, JSON-LD du Store (specialOpeningHoursSpecification) ;
// - bandeaux du header (thème « annonce », prioritaire ; pendant une période
//   décorée, il en garde le décor : lib/saison, annoncesDansLesSaisons) ;
// - dates limites de Noël (/livraison, tiroir du panier, /stores) ;
// - horaires des fêtes (/stores, pied de page, llms.txt).
// Tout expire seul : rien de passé ne s'affiche, on peut laisser les entrées
// ici ou les retirer au ménage suivant.
//
// Pur, sans réseau. Testé dans fermetures.test.ts.

import type { PeriodeSaison } from './saison'

const NBSP = ' '

export interface JourSpecial {
  /** Jour concerné, heure de Paris (AAAA-MM-JJ). */
  date: string
  /** « mercredi 11 novembre » */
  libelle: string
  /** null : fermé toute la journée ; sinon les horaires de ce jour. */
  horaires: { ouvre: string; ferme: string } | null
}

export interface BandeauAnnonce {
  /** Bornes ISO UTC, incluses. */
  du: string
  au: string
  texte: string
  lien: string | null
  /**
   * Bandeau qu'on peut couper sans mise en ligne : écrire cette clé dans le
   * métachamp boutique `bodystart.bandeau_coupe` (lib/shopify/bandeau-coupe).
   */
  cle?: string
}

export const JOURS_SPECIAUX: JourSpecial[] = [
  // Décision de la direction du 10/11/2026 : fermé le mercredi 11/11/2026.
  { date: '2026-11-11', libelle: 'mercredi 11 novembre', horaires: null },
  // Fêtes 2026 : décisions de l'utilisateur du 02/12/2026 (demande de l'Agent
  // Digital du 08/12). Le dimanche 27/12 est fermé comme tous les dimanches.
  { date: '2026-12-24', libelle: 'jeudi 24 décembre', horaires: { ouvre: '11:00', ferme: '16:00' } },
  { date: '2026-12-25', libelle: 'vendredi 25 décembre', horaires: null },
  { date: '2026-12-26', libelle: 'samedi 26 décembre', horaires: null },
  { date: '2026-12-31', libelle: 'jeudi 31 décembre', horaires: null },
  { date: '2027-01-01', libelle: 'vendredi 1er janvier', horaires: null },
  // Ajouté par l'utilisateur le 29/12/2026 (Gestion). Le dimanche 03/01 est fermé comme tous les dimanches.
  { date: '2027-01-02', libelle: 'samedi 2 janvier', horaires: null },
]

export const BANDEAUX_ANNONCE: BandeauAnnonce[] = [
  {
    du: '2026-11-10T00:00:00.000Z',
    au: '2026-11-11T22:59:59.000Z', // 11/11, 23 h 59 59 à Paris
    texte: `Boutique fermée exceptionnellement le mercredi 11 novembre · Commandes Click & Collect prêtes jeudi 12/11 dès 11${NBSP}h`,
    lien: '/livraison',
  },
  // Dates limites de Noël : chaque bandeau ne cite que les dates encore à venir.
  {
    du: '2026-12-08T23:00:00.000Z', // 09/12 à minuit
    au: '2026-12-17T10:59:59.000Z', // 17/12 à midi
    texte: `Commande avant le 17/12 midi en relais, le 18/12 midi en Colissimo, ou retire en boutique jusqu'au 24/12 à 16${NBSP}h.`,
    lien: '/livraison#noel',
  },
  {
    du: '2026-12-17T11:00:00.000Z',
    au: '2026-12-18T10:59:59.000Z', // 18/12 à midi
    texte: `Commande avant le 18/12 midi en Colissimo, ou retire en boutique jusqu'au 24/12 à 16${NBSP}h.`,
    lien: '/livraison#noel',
  },
  {
    du: '2026-12-18T11:00:00.000Z',
    au: '2026-12-24T14:59:59.000Z', // 24/12 à 16 h
    texte: `Pour Noël, retire ta commande en boutique jusqu'au jeudi 24/12 à 16${NBSP}h.`,
    lien: '/livraison#noel',
  },
  {
    du: '2026-12-24T15:00:00.000Z', // 24/12 à 16 h
    au: '2026-12-26T22:59:59.000Z', // 26/12, 23 h 59 59
    texte: `Boutique fermée jusqu'au lundi 28/12 à 11${NBSP}h. Le site reste ouvert${NBSP}: les commandes partent le lundi 28.`,
    lien: '/stores',
  },
  // Offre en boutique du 28 au 30/12 (validée le 02/12) : 30 cadeaux, donnés en
  // caisse, rien dans le panier du site. Plus de cadeaux : couper avec la clé.
  {
    du: '2026-12-26T23:00:00.000Z', // 27/12 à minuit
    au: '2026-12-28T09:59:59.000Z', // 28/12 à 11 h
    texte: `Lundi, on rouvre${NBSP}: du 28 au 30/12 en boutique, un cadeau au choix dès 100${NBSP}€ de compléments.`,
    lien: '/stores',
    cle: 'cadeaux-28-12',
  },
  {
    du: '2026-12-28T10:00:00.000Z', // 28/12 à 11 h
    au: '2026-12-30T17:59:59.000Z', // 30/12 à 19 h
    texte: `Jusqu'au 30/12 en boutique${NBSP}: un cadeau au choix dès 100${NBSP}€ de compléments. 30 cadeaux, tant qu'il en reste.`,
    lien: '/stores',
    cle: 'cadeaux-28-12',
  },
  {
    du: '2026-12-30T18:00:00.000Z', // 30/12 à 19 h
    au: '2027-01-03T22:59:59.000Z', // 03/01, 23 h 59 59
    texte: `Boutique fermée jusqu'au lundi 04/01 à 11${NBSP}h. Le site reste ouvert${NBSP}: les commandes partent le lundi 4.`,
    lien: '/stores',
  },
]

/** Conditions de l'offre des bandeaux « cadeaux-28-12 », sur /stores (texte de Gestion, 23/12/2026). */
export const OFFRE_BOUTIQUE = {
  cle: 'cadeaux-28-12',
  titre: `Du 28 au 30 décembre en boutique${NBSP}: ton cadeau dès 100${NBSP}€`,
  lignes: [
    `Au choix${NBSP}: un pot de créatine de 500${NBSP}g, ou le duo oméga 3 et magnésium.`,
    `Dès 100${NBSP}€ de compléments sur ton ticket, les accessoires ne comptent pas. Un cadeau par ticket, 30 en tout, tant qu'il en reste.`,
    'En boutique seulement, pas avec un code de réduction. Tes bons de cagnotte restent valables.',
  ],
}

/** Mêmes dates que ses bandeaux : début du premier, fin du dernier. */
export function offreBoutiqueActive(now: Date): boolean {
  const t = now.getTime()
  return BANDEAUX_ANNONCE.some((b) => b.cle === OFFRE_BOUTIQUE.cle && Date.parse(b.du) <= t && t <= Date.parse(b.au) + 999)
}

export interface DateLimite {
  mode: string
  quand: string
  /** Fin d'affichage de la ligne (ISO UTC, incluse) : la date limite elle-même. */
  jusqua: string
}

/** Dates limites pour Noël 2026 (décisions du 02/12/2026). */
export const DATES_LIMITES_NOEL: DateLimite[] = [
  { mode: 'Point relais', quand: `commande avant le jeudi 17/12 à 12${NBSP}h`, jusqua: '2026-12-17T10:59:59.000Z' },
  { mode: 'Colissimo', quand: `commande avant le vendredi 18/12 à 12${NBSP}h`, jusqua: '2026-12-18T10:59:59.000Z' },
  { mode: 'Retrait en boutique', quand: `jusqu'au jeudi 24/12 à 16${NBSP}h`, jusqua: '2026-12-24T14:59:59.000Z' },
]

/**
 * Envoi des commandes autour des fermetures. Même règle que lib/arrivee : départ le
 * jour même avant midi, sinon à la prochaine ouverture.
 */
export const ENVOIS_FETES: { jusqua: string; texte: string }[] = [
  { jusqua: '2026-12-27T22:59:59.000Z', texte: 'Les commandes du site passées du 24/12 après-midi au 27/12 partent le lundi 28/12.' },
  { jusqua: '2027-01-03T22:59:59.000Z', texte: 'Les commandes passées du 30/12 après-midi au 03/01 partent le lundi 04/01.' },
]

/** Horaires des fêtes 2026 (/stores, pied de page, llms.txt), affichés jusqu'au 03/01 au soir. */
export const HORAIRES_FETES = {
  jusqua: '2027-01-03T22:59:59.000Z',
  lignes: [
    `Mercredi 30/12${NBSP}: 11${NBSP}h à 19${NBSP}h`,
    `Du jeudi 31/12 au dimanche 03/01${NBSP}: fermé`,
    `Lundi 04/01${NBSP}: réouverture à 11${NBSP}h`,
  ],
  /** Exception aux « jours fériés compris » de la règle générale. */
  exception: `Exception aux jours fériés${NBSP}: fermé le 01/01.`,
}

/**
 * Résumé des fêtes du pied de page (lien vers /stores#horaires-fetes) : chaque
 * phrase ne cite que les dates encore à venir. Planning du 02/12/2026, 2 janvier
 * ajouté le 29/12.
 */
export const RESUMES_FETES: { jusqua: string; texte: string }[] = [
  {
    jusqua: '2026-12-24T14:59:59.000Z', // 24/12 à 16 h
    texte: `Fêtes${NBSP}: fermé du 25 au 27/12, le 31/12 et le 01/01${NBSP}; le 24/12 jusqu'à 16${NBSP}h, horaires ici`,
  },
  {
    jusqua: '2026-12-27T22:59:59.000Z', // 27/12, 23 h 59 59
    texte: `Fêtes${NBSP}: fermé jusqu'au 27/12, le 31/12 et le 01/01, horaires ici`,
  },
  {
    jusqua: '2027-01-03T22:59:59.000Z', // 03/01, 23 h 59 59
    texte: `Fermé du 31 décembre au 3 janvier, réouverture lundi 4 janvier à 11${NBSP}h`,
  },
]

/**
 * Couleurs sobres du bandeau d'annonce : fond sage, texte et liseré spruce
 * (design system : jamais de bandeau vert plein). Contraste 7,2:1.
 */
const ANNONCE = { accent: '#EEF4EC', accent2: '#2D5A2D', texteSurAccent: '#2D5A2D' }

/** Date du jour à Paris (AAAA-MM-JJ). */
export function dateDeParis(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/** « 2026-11-10 » + 2 jours → « 2026-11-12 » (calendrier, sans heure). */
export function decalerDate(date: string, jours: number): string {
  const [a, m, j] = date.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, j + jours)).toISOString().slice(0, 10)
}

/** Horaires spéciaux du jour `date` : null s'il est fermé, undefined s'il suit la règle générale. */
export function horairesDuJour(
  date: string,
  jours: JourSpecial[] = JOURS_SPECIAUX
): { ouvre: string; ferme: string } | null | undefined {
  const j = jours.find((x) => x.date === date)
  return j ? j.horaires : undefined
}

/** Le jour `date` (AAAA-MM-JJ, Paris) est-il fermé toute la journée ? */
export function estJourFerme(date: string, jours: JourSpecial[] = JOURS_SPECIAUX): boolean {
  return horairesDuJour(date, jours) === null
}

/**
 * Plage d'ouverture effective d'un jour : la plage habituelle (undefined si le
 * jour est fermé d'habitude), sauf jour spécial (fermé ou horaires réduits).
 */
export function plageEffective<P extends { open: string; close: string }>(
  date: string,
  habituelle: P | undefined,
  jours: JourSpecial[] = JOURS_SPECIAUX
): { open: string; close: string } | undefined {
  const s = horairesDuJour(date, jours)
  if (s === null) return undefined
  if (s) return { open: s.ouvre, close: s.ferme }
  return habituelle
}

/** Jours spéciaux du jour ou à venir (heure de Paris), dans l'ordre. */
export function joursSpeciauxAVenir(now: Date, jours: JourSpecial[] = JOURS_SPECIAUX): JourSpecial[] {
  const aujourdhui = dateDeParis(now)
  return jours.filter((j) => j.date >= aujourdhui).sort((a, b) => a.date.localeCompare(b.date))
}

/** Bandeaux, au format du mode saison (thème « annonce », sans décor). */
export function periodesAnnonce(bandeaux: BandeauAnnonce[] = BANDEAUX_ANNONCE): PeriodeSaison[] {
  return bandeaux.map((b) => ({
    theme: 'annonce',
    du: new Date(b.du).toISOString(),
    au: new Date(b.au).toISOString(),
    texte: b.texte,
    lien: b.lien,
    ...ANNONCE,
    decor: null,
    ...(b.cle ? { cle: b.cle } : {}),
  }))
}

/** Dates limites de Noël encore à venir à `now` (vide après le 24/12 à 16 h). */
export function datesLimitesActives(now: Date, lignes: DateLimite[] = DATES_LIMITES_NOEL): DateLimite[] {
  const t = now.getTime()
  return lignes.filter((l) => t <= Date.parse(l.jusqua) + 999)
}

/** Phrase sur l'envoi des commandes pendant la fermeture, ou null hors période. */
export function envoiFetesActif(now: Date): string | null {
  return ENVOIS_FETES.filter((e) => now.getTime() <= Date.parse(e.jusqua) + 999).map((e) => e.texte).join(' ') || null
}

/** Horaires des fêtes à afficher à `now`, ou null après le 03/01 au soir. */
export function horairesFetesActifs(now: Date): typeof HORAIRES_FETES | null {
  return now.getTime() <= Date.parse(HORAIRES_FETES.jusqua) + 999 ? HORAIRES_FETES : null
}

/** Phrase des fêtes du pied de page à `now`, ou null une fois le 03/01 passé. */
export function resumeFetesActif(now: Date): string | null {
  return RESUMES_FETES.find((r) => now.getTime() <= Date.parse(r.jusqua) + 999)?.texte ?? null
}

/**
 * JSON-LD : un jour spécial à venir = OpeningHoursSpecification de ce seul
 * jour ; fermé = ouvert et fermé à 00:00 (forme reconnue par Google).
 */
export function horairesSpeciauxJsonLd(now: Date, jours: JourSpecial[] = JOURS_SPECIAUX) {
  return joursSpeciauxAVenir(now, jours).map((j) => ({
    '@type': 'OpeningHoursSpecification',
    validFrom: j.date,
    validThrough: j.date,
    opens: j.horaires ? j.horaires.ouvre : '00:00',
    closes: j.horaires ? j.horaires.ferme : '00:00',
  }))
}
