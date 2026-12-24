// Arrivée estimée d'une commande livrée (24/12/2026) : trois visiteurs sur sept
// cherchaient la date, le site ne donnait que le départ. Toujours « estimée ».
//
// Départ : le jour même si la boutique est ouverte et que la commande passe avant
// midi, sinon le prochain jour d'ouverture (même règle que les dates limites de
// Noël et que « commandes du 24/12 après-midi au 27/12 : départ le 28 »).
// Puis les délais de lib/shipping, en jours ouvrés comme sur /livraison : ni
// samedi, ni dimanche, ni jour férié. Pur, testé.
import { dateDeParis, decalerDate } from './fermetures'
import { heureDeParis, ouvreLe, type PlageHoraire } from './store-hours'

export interface Arrivee {
  /** AAAA-MM-JJ, au plus tôt et au plus tard. */
  du: string
  au: string
}

const MIDI = 12 * 60
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const jourSemaine = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay()

/** Dimanche de Pâques (algorithme de Meeus). */
function paques(a: number): string {
  const b = a % 19, c = Math.floor(a / 100), d = a % 100
  const e = (19 * b + c - Math.floor(c / 4) - Math.floor((c - Math.floor((c + 8) / 25) + 1) / 3) + 15) % 30
  const f = (32 + 2 * (c % 4) + 2 * Math.floor(d / 4) - e - (d % 4)) % 7
  const g = e + f - 7 * Math.floor((b + 11 * e + 22 * f) / 451) + 114
  return `${a}-${String(Math.floor(g / 31)).padStart(2, '0')}-${String((g % 31) + 1).padStart(2, '0')}`
}

const FIXES = ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25']

/** Jour férié en France métropolitaine. */
export function estFerie(date: string): boolean {
  const p = paques(Number(date.slice(0, 4)))
  return FIXES.includes(date.slice(5)) || [1, 39, 50].some((n) => decalerDate(p, n) === date)
}

const ouvre = (date: string) => ![0, 6].includes(jourSemaine(date)) && !estFerie(date)

function ajouterOuvres(depart: string, n: number): string {
  let d = depart
  for (let reste = n; reste > 0; ) {
    d = decalerDate(d, 1)
    if (ouvre(d)) reste--
  }
  return d
}

/** Jour où part une commande passée maintenant. null : pas d'ouverture dans le mois. */
export function jourDeDepart(hours: PlageHoraire[], now: Date): string | null {
  const aujourdhui = dateDeParis(now)
  for (let i = heureDeParis(now).minutes < MIDI ? 0 : 1; i <= 31; i++) {
    const d = decalerDate(aujourdhui, i)
    if (ouvreLe(hours, d)) return d
  }
  return null
}

export function arriveeEstimee(hours: PlageHoraire[], [min, max]: [number, number], now: Date): Arrivee | null {
  const depart = jourDeDepart(hours, now)
  return depart ? { du: ajouterOuvres(depart, min), au: ajouterOuvres(depart, max) } : null
}

const court = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}`
const long = (date: string) => `${JOURS[jourSemaine(date)]} ${court(date)}`

/** « entre le mercredi 30/12 et le jeudi 31/12 » ; `bref` : « entre le 30/12 et le 31/12 ». */
export function texteArrivee({ du, au }: Arrivee, bref = false): string {
  const ecrire = bref ? court : long
  return du === au ? `le ${ecrire(du)}` : `entre le ${ecrire(du)} et le ${ecrire(au)}`
}
