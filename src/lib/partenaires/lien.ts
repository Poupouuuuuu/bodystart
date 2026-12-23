// Lien d'un partenaire : bodystart-nutrition.fr/avec/CODE, ou ?avec=CODE sur
// n'importe quelle page (Gestion, 23/12/2026). L'appareil garde le mot du code
// et sa date de fin, rien d'autre : ni identifiant, ni suivi.
import { bonDuCode } from '@/lib/fidelite/regles'
import { REMISE_CLIENT } from './regles'

export const PARAMETRE = 'avec'
export const REMISE = `−${REMISE_CLIENT * 100}\u00a0%`
const CLE = 'bs-code-lien'
const DUREE_MS = 30 * 24 * 60 * 60 * 1000
const CHANGE = 'bs:code-lien'

/** Adresse courte à partager, sans https:// pour l'affichage. */
export const lienCourt = (code: string) => `bodystart-nutrition.fr/avec/${code}`

/** Stockage bloqué (navigation privée) : le code vaut pour cette page. */
let memoire: string | null = null

export function lireCodeLien(): string | null {
  try {
    const x = JSON.parse(window.localStorage.getItem(CLE) ?? 'null') as { code?: unknown; fin?: unknown } | null
    return x && typeof x.code === 'string' && typeof x.fin === 'number' && Date.now() < x.fin ? x.code : memoire
  } catch {
    return memoire
  }
}

function ecrire(code: string | null) {
  memoire = code
  try {
    if (code) window.localStorage.setItem(CLE, JSON.stringify({ code, fin: Date.now() + DUREE_MS }))
    else window.localStorage.removeItem(CLE)
  } catch {
    /* la mémoire de la page suffit */
  }
  window.dispatchEvent(new Event(CHANGE))
}
export const garderCodeLien = (code: string) => ecrire(code)
export const oublierCodeLien = () => ecrire(null)

/** Pour useSyncExternalStore : cet onglet et les autres. */
export function suivreCodeLien(rappel: () => void): () => void {
  window.addEventListener(CHANGE, rappel)
  window.addEventListener('storage', rappel)
  return () => {
    window.removeEventListener(CHANGE, rappel)
    window.removeEventListener('storage', rappel)
  }
}

type Codes = readonly { code: string; applicable?: boolean }[] | null | undefined
export const memeCode = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase()

/** Le code du lien, s'il est posé et accepté dans ce panier. */
export const codeLienPose = (codes: Codes, lien: string | null) =>
  lien !== null && !!codes?.some((c) => c.applicable !== false && memeCode(c.code, lien))

/** Codes du panier avec le bon de cagnotte à la place du code du lien : les deux ne vont pas ensemble. */
export const avecBon = (actuels: readonly string[], bon: string, lien: string | null): string[] => [
  ...actuels.filter((c) => !bonDuCode(c) && !(lien && memeCode(c, lien))),
  bon,
]
