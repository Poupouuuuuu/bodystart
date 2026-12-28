// Textes et choix du tiroir panier (refonte 2027). Pur, sans réseau, testé dans
// panier-affichage.test.ts. Aucun montant ici : cadeaux du métachamp
// (lib/paliers), livraison de lib/livraison-panier, horaires de BODY_START_STORES.

import type { Family } from './merchandising'
import type { Palier } from './paliers'
import type { ShopifyCart } from './shopify/types'
import { statutOuverture, type PlageHoraire } from './store-hours'

const OFFERT = /^(.+?) offert(e)?$/i

/** « Crunch Bar », « Shaker ». */
export function nomPalier(p: Pick<Palier, 'type' | 'libelle'>): string {
  return p.libelle.match(OFFERT)?.[1] ?? p.libelle
}

/** « Offerte » pour une Crunch Bar, « Offert » pour un shaker. */
export const motOffert = (p: Pick<Palier, 'libelle'> | null | undefined): string => (/offerte$/i.test(p?.libelle.trim() ?? '') ? 'Offerte' : 'Offert')

/**
 * Suite de « 36,90 €, avec … » : l'accroche du palier, sinon tirée du libellé
 * (« Crunch Bar offerte » → « ta Crunch Bar offerte »). null si le libellé n'a pas
 * cette forme.
 */
export function accrochePalier(p: Pick<Palier, 'type' | 'libelle' | 'accroche'>): string | null {
  if (p.accroche) return p.accroche
  const m = p.libelle.match(OFFERT)
  if (!m) return null
  const [, nom, feminin] = m
  const possessif = feminin && !/^[aeiouyhéèê]/i.test(nom) ? 'ta' : 'ton'
  // Un seul mot = nom commun (« shaker ») ; plusieurs = nom de produit, gardé tel quel.
  return `${possessif} ${nom.includes(' ') ? nom : nom.toLowerCase()} offert${feminin ?? ''}`
}

/** Quand retirer : « immédiat » pendant l'ouverture, sinon « demain à 11 h », « dès 11 h ». null : inconnu. */
export function quandRetrait(hours: PlageHoraire[], now: Date): string | null {
  const { ouvert, libelle } = statutOuverture(hours, now)
  if (ouvert) return 'immédiat'
  return libelle.match(/ouvre (.+)$/)?.[1]?.replace(/^à /, 'dès ') ?? null
}

/**
 * Créatine à proposer d'abord (Gestion, 22/12/2026) : une protéine ou un gainer
 * au panier, sans créatine. null si elle est le cadeau d'un palier atteint.
 */
export function creatineDuPanier<T extends { variantId: string | null }>(
  creatine: T | null | undefined,
  famillesPanier: ReadonlySet<Family>,
  cadeauxAtteints: ReadonlySet<string>
): T | null {
  if (!creatine?.variantId || cadeauxAtteints.has(creatine.variantId) || famillesPanier.has('creatine')) return null
  return famillesPanier.has('proteine') || famillesPanier.has('gainer') ? creatine : null
}

/** Palier dont le cadeau est un shaker : en proposer un à plein prix juste à côté n'a pas de sens. */
export const offreUnShaker = (p: Pick<Palier, 'type' | 'libelle'> | null | undefined): boolean => p?.type === 'cadeau' && /shaker/i.test(p.libelle)

/**
 * Total affiché, sans les frais de port : Shopify les ajoute à `totalAmount` dès qu'une
 * adresse est sur le panier, alors que la livraison se choisit au paiement (28/12/2026).
 */
export function totalSansPort(cart: Pick<ShopifyCart, 'cost'>, remisesCommande: number) {
  const { totalAmount, subtotalAmount } = cart.cost
  const articles = Math.round((parseFloat(subtotalAmount.amount) - remisesCommande) * 100) / 100
  return { ...totalAmount, amount: Math.min(parseFloat(totalAmount.amount), Math.max(0, articles)).toFixed(2) }
}

/** Nombre d'articles proposés sous « Tu peux ajouter ». */
export const MAX_AJOUTS = 2

/**
 * « Tu peux ajouter » : l'article qui fait atteindre le prochain palier
 * (lib/paliers/suggestion) d'abord, puis les meilleures ventes. Jamais un
 * article du panier ni de la même famille (pas de whey avec une whey), un seul
 * par famille, jamais à plein prix le cadeau d'un palier atteint.
 */
export function choisirAjouts<T extends { handle: string; variantId: string | null; family?: Family }>({
  articles,
  premiers = [],
  handlesPanier,
  famillesPanier,
  cadeauxAtteints,
}: {
  articles: T[]
  /** À montrer d'abord, dans l'ordre : créatine sous une protéine, puis l'article du palier. */
  premiers?: (T | null | undefined)[]
  handlesPanier: ReadonlySet<string>
  famillesPanier: ReadonlySet<Family>
  cadeauxAtteints: ReadonlySet<string>
}): T[] {
  const ajouts: T[] = []
  const familles = new Set(famillesPanier)
  for (const p of premiers) {
    if (!p || ajouts.some((a) => a.handle === p.handle) || ajouts.length >= MAX_AJOUTS) continue
    ajouts.push(p)
    if (p.family) familles.add(p.family)
  }
  for (const a of articles) {
    if (ajouts.length >= MAX_AJOUTS) break
    if (!a.variantId || ajouts.some((x) => x.handle === a.handle) || handlesPanier.has(a.handle)) continue
    if (cadeauxAtteints.has(a.variantId) || (a.family && familles.has(a.family))) continue
    if (a.family) familles.add(a.family)
    ajouts.push(a)
  }
  return ajouts
}
