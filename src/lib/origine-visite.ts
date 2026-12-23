// ============================================================
// Origine de la visite, jointe à la commande (Gestion, 23/12/2026)
// ============================================================
// Le site ou la campagne qui a amené le client, et la première page vue,
// passent dans trois attributs du panier. Shopify les recopie sur la commande
// (préfixe « _ » : pas affichés au paiement).
//
// Rien n'est gardé sans l'accord « mesure d'audience » : tant qu'il manque,
// l'arrivée reste dans la mémoire de la page et disparaît avec elle. Accord
// retiré : effacée de l'appareil et du panier. 30 jours au plus.
// Aucun identifiant de clic (gclid, fbclid…), aucun paramètre d'adresse.
import { isOrigineGranted } from './consent'
import { pageSansMesure } from './pages-sans-mesure'

export interface Attribut {
  key: string
  value: string
}
interface Arrivee {
  origine: string
  campagne?: string
  page: string
}

const CLE = 'bs-origine'
const DUREE_MS = 30 * 24 * 60 * 60 * 1000
export const CLES_ORIGINE = ['_origine', '_campagne', '_arrivee']
export const DIRECT = 'accès direct'

/** Retour depuis le site, le paiement ou une banque : ce n'est pas une nouvelle arrivée. */
const INTERNES = ['bodystart-nutrition.fr', 'myshopify.com', 'shopify.com', 'shop.app', 'paypal.com', 'klarna.com']
const estInterne = (hote: string, site: string) => hote === site || INTERNES.some((d) => hote === d || hote.endsWith(`.${d}`))

/** Valeur d'un lien : courte, sans caractère de contrôle ; écartée si elle contient un e-mail. */
function valeur(brut: string | null): string {
  const v = (brut ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  return v.includes('@') ? '' : v
}

/** null : page du site ouverte depuis le site, ou page sans mesure. Pur. */
export function lireArrivee(adresse: string, referent: string): Arrivee | null {
  const url = new URL(adresse)
  if (pageSansMesure(url.pathname)) return null
  const page = url.pathname.slice(0, 120)
  const [source, support, campagne] = ['utm_source', 'utm_medium', 'utm_campaign'].map((k) => valeur(url.searchParams.get(k)))
  if (source) return { origine: [source, support].filter(Boolean).join(' / '), ...(campagne && { campagne }), page }
  let hote = ''
  try {
    hote = new URL(referent).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    /* pas de site référent */
  }
  if (!hote) return { origine: DIRECT, page }
  return estInterne(hote, url.hostname.replace(/^www\./, '')) ? null : { origine: hote.slice(0, 80), page }
}

function lireStocke(maintenant: number): Arrivee | null {
  try {
    const x = JSON.parse(window.localStorage.getItem(CLE) ?? 'null') as (Arrivee & { le: number }) | null
    if (!x || typeof x.origine !== 'string' || typeof x.page !== 'string') return null
    if (!(maintenant - x.le >= 0 && maintenant - x.le < DUREE_MS)) {
      window.localStorage.removeItem(CLE)
      return null
    }
    return x
  } catch {
    return null
  }
}

/** Arrivée de ce chargement de page ; `undefined` tant qu'elle n'est pas lue. */
let arrivee: Arrivee | null | undefined

/** À appeler une fois par chargement, avant que l'adresse ne soit nettoyée ou changée. */
export function noterArrivee(): void {
  if (arrivee !== undefined) return
  const nav = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined
  // Page rechargée ou retour arrière : le référent est celui d'une visite déjà lue.
  const relue = nav?.type === 'reload' || nav?.type === 'back_forward'
  arrivee = relue && lireStocke(Date.now()) ? null : lireArrivee(window.location.href, document.referrer)
}

/** Met l'appareil en accord avec le choix du client, puis rend les attributs à joindre ([] sans accord). */
export function attributsOrigine(maintenant = Date.now()): Attribut[] {
  try {
    if (!isOrigineGranted()) {
      window.localStorage.removeItem(CLE)
      return []
    }
    const garde = lireStocke(maintenant)
    // Un accès direct n'efface pas la campagne qui a fait connaître le site.
    if (arrivee && !(garde && arrivee.origine === DIRECT)) {
      window.localStorage.setItem(CLE, JSON.stringify({ ...arrivee, le: maintenant }))
    }
    arrivee = null
    const x = lireStocke(maintenant)
    if (!x) return []
    return [
      { key: '_origine', value: x.origine },
      ...(x.campagne ? [{ key: '_campagne', value: x.campagne }] : []),
      { key: '_arrivee', value: x.page },
    ]
  } catch {
    return [] // stockage bloqué : le panier marche sans
  }
}

/** Attributs du panier avec l'origine à jour, ou null s'ils sont déjà justes. */
export function avecOrigine(actuels: readonly { key: string; value: string | null }[], origine: Attribut[]): Attribut[] | null {
  const lire = (l: readonly { key: string; value: string | null }[]) => CLES_ORIGINE.map((k) => l.find((a) => a.key === k)?.value ?? '').join('\n')
  if (lire(actuels) === lire(origine)) return null
  const autres = actuels.filter((a): a is Attribut => a.value != null && !CLES_ORIGINE.includes(a.key))
  return [...autres.map(({ key, value }) => ({ key, value })), ...origine]
}
