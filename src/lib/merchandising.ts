// ============================================================
// Mise en avant automatique (best-sellers, suggestions, panier)
// ============================================================
// Règles du 08/10/2026 :
// - les blocs AUTOMATIQUES (complément des vedettes de l'accueil, suggestions
//   sous une fiche, « Tu peux ajouter » du panier) ne mettent jamais en avant les
//   marques exclues ci-dessous. Elles restent au catalogue. Les vedettes de
//   l'accueil choisies dans le metafield (lib/vedettes) font exception ;
// - la carte cadeau n'y entre jamais non plus (22/12/2026) : ses ventes en
//   caisse la mettraient dans « Ce qui part vite » ;
// - une suggestion n'est jamais un produit CONCURRENT du produit affiché (pas
//   de whey sous une whey) : on propose ce qui va avec (créatine, shaker,
//   crème de riz, collation…).
// Pur et sans dépendance serveur : utilisé aussi par le tiroir panier.

/** Marques jamais mises en avant automatiquement. */
export const EXCLUDED_AUTO_VENDORS = ['Eric Favre', 'French Nutrition'] as const

const norm = (s?: string | null) =>
  (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

const EXCLUDED = new Set(EXCLUDED_AUTO_VENDORS.map(norm))

export function isAutoPromotable(p: { vendor?: string | null; isGiftCard?: boolean | null }): boolean {
  return !EXCLUDED.has(norm(p.vendor)) && p.isGiftCard !== true
}

export type Family =
  | 'proteine'
  | 'gainer'
  | 'creatine'
  | 'glucides'
  | 'collation'
  | 'acides-amines'
  | 'pre-workout'
  | 'bruleur'
  | 'sante'
  | 'boisson'
  | 'shaker'
  | 'accessoire'
  | 'pack'
  | 'autre'

/** Famille d'un produit, d'après son type Shopify (et l'étiquette pour gainer / shaker). */
export function familyOf(p: { productType?: string | null; tags?: string[] | null }): Family {
  const type = norm(p.productType)
  const tags = (p.tags ?? []).map(norm)
  switch (type) {
    case 'pack':
      return 'pack'
    case 'proteines':
      return tags.includes('gainer') ? 'gainer' : 'proteine'
    case 'creatine':
      return 'creatine'
    case 'glucides':
      return 'glucides'
    case 'barres proteinees':
    case 'snacks':
      return 'collation'
    case 'acides amines':
      return 'acides-amines'
    case 'pre-workout':
    case 'boosters':
      return 'pre-workout'
    case 'bruleur':
      return 'bruleur'
    case 'sante':
      return 'sante'
    case 'boissons':
      return 'boisson'
    case 'accessoires':
      return tags.includes('shaker') ? 'shaker' : 'accessoire'
    default:
      return 'autre'
  }
}

/**
 * Ce qui complète une famille, par ordre de préférence. Jamais la famille
 * elle-même, ni une famille concurrente (gainer sous une whey et inversement).
 */
export const COMPLEMENTS: Record<Family, Family[]> = {
  proteine: ['creatine', 'shaker', 'glucides', 'collation'],
  gainer: ['creatine', 'shaker', 'collation'],
  creatine: ['proteine', 'shaker', 'collation'],
  glucides: ['proteine', 'creatine', 'shaker'],
  collation: ['proteine', 'creatine', 'boisson'],
  'acides-amines': ['creatine', 'proteine', 'shaker'],
  'pre-workout': ['creatine', 'acides-amines', 'shaker'],
  bruleur: ['proteine', 'collation', 'shaker'],
  sante: ['collation', 'creatine', 'proteine'],
  boisson: ['collation', 'creatine', 'proteine'],
  shaker: ['proteine', 'creatine', 'collation'],
  accessoire: ['proteine', 'creatine', 'collation'],
  pack: ['shaker', 'collation', 'creatine'],
  autre: ['proteine', 'creatine', 'collation'],
}

interface Candidate {
  handle: string
  vendor?: string | null
  productType?: string | null
  tags?: string[] | null
  availableForSale?: boolean
  isGiftCard?: boolean | null
}

/** Empreinte stable d'une chaîne (FNV-1a 32 bits) : même fiche, même choix. */
function empreinte(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/**
 * Créatine proposée en premier sous une protéine ou un gainer et dans le panier
 * (demande de Gestion, 22/12/2026) : la Dedicated 500 g. Épuisée : la meilleure
 * vente des autres créatines en stock.
 */
export const CREATINE_EN_PREMIER = 'dedicated-nutrition-micronized-creatine-monohydrate'

/** Whey proposée en premier sous une créatine, dans ce format s'il est en stock (Gestion, 23/12/2026). */
export const WHEY_EN_PREMIER = { handle: 'whey-native-protimuscle', format: '1 kg' }

/** Avec un collagène (Gestion, 24/12/2026) : ces deux-là s'ils sont en stock, ni créatine ni cookie. */
export const AVEC_COLLAGENE = ['vitamin-c-dy-60-comprimes', 'omega-3-fish-oil-epa-dha']
export const estCollagene = (p: Candidate) => familyOf(p) === 'sante' && (p.tags ?? []).some((t) => norm(t) === 'collagene')

/** `pool` : créatines en stock, meilleures ventes d'abord. */
export const creatineAProposer = <T extends { handle: string }>(pool: readonly T[]): T | undefined =>
  pool.find((p) => p.handle === CREATINE_EN_PREMIER) ?? pool[0]

const estWhey = (p: Candidate & { title?: string }) => (p.tags ?? []).some((t) => norm(t) === 'whey') || /\bwhey\b/i.test(p.title ?? '')

/** Pour arriver à 4 suggestions, dans cet ordre. */
const EN_COMPLEMENT: Family[] = ['shaker', 'collation']

/**
 * Suggestions pour un produit affiché : produits des familles complémentaires,
 * marques exclues retirées, disponibles, UN SEUL par famille, dans l'ordre de
 * préférence des familles. Moins de `n` résultats plutôt que deux produits de
 * la même famille (relecture du 08/10/2026 : deux créatines proposées sous une
 * whey) ou un concurrent.
 *
 * `parmi` : le produit de chaque famille est pris parmi ses `parmi` meilleures
 * ventes (ordre du pool), selon une empreinte de la fiche affichée. Stable d'un
 * rendu à l'autre, mais varié d'une fiche à l'autre (SEO 2 : avec 1, toutes
 * les wheys proposaient les 4 mêmes produits). Par défaut 1 : la meilleure
 * vente de chaque famille.
 *
 * Deux choix fixes (Gestion, 22/12/2026) : la créatine de CREATINE_EN_PREMIER, et
 * une whey en premier sous une créatine : celle de WHEY_EN_PREMIER, sinon une autre
 * whey (pas une protéine végétale ou d'œuf).
 *
 * Il manque un produit ? Un shaker, sinon une barre (Gestion, 22/12/2026), si
 * la famille n'est ni celle de la fiche ni déjà proposée.
 */
export function pickComplements<T extends Candidate>(current: Candidate, pool: T[], n = 4, parmi = 1): T[] {
  const famille = familyOf(current)
  if (estCollagene(current)) {
    const deux = AVEC_COLLAGENE.flatMap((h) => pool.find((p) => p.handle === h && p.availableForSale !== false) ?? [])
    const shaker = pool.find((p) => familyOf(p) === 'shaker' && p.availableForSale !== false && isAutoPromotable(p))
    if (deux.length > 0) return [...deux, ...(shaker ? [shaker] : [])].slice(0, n)
  }
  const preferees = COMPLEMENTS[famille]
  const wanted = [...preferees, ...EN_COMPLEMENT.filter((f) => f !== famille && !preferees.includes(f))]
  const byFamily = new Map<Family, T[]>(wanted.map((f) => [f, []]))
  const seen = new Set<string>([current.handle])
  for (const p of pool) {
    if (seen.has(p.handle) || p.availableForSale === false || !isAutoPromotable(p)) continue
    const list = byFamily.get(familyOf(p))
    if (!list) continue
    list.push(p)
    seen.add(p.handle)
  }
  const out: T[] = []
  for (const f of wanted) {
    let list = byFamily.get(f) ?? []
    if (famille === 'creatine' && f === 'proteine' && list.some(estWhey)) list = list.filter(estWhey)
    const choix = Math.min(list.length, Math.max(1, parmi))
    const wheyChoisie = famille === 'creatine' && f === 'proteine' ? list.find((x) => x.handle === WHEY_EN_PREMIER.handle) : undefined
    const p = f === 'creatine' ? creatineAProposer(list) : (wheyChoisie ?? (choix > 0 ? list[empreinte(`${current.handle}|${f}`) % choix] : undefined))
    if (p && out.length < n) out.push(p)
  }
  return out
}

