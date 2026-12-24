// Textes et choix du tiroir panier (refonte 2027). Pur, sans réseau, testé dans
// panier-affichage.test.ts. Aucun montant ici : paliers du métachamp
// (lib/paliers), tarifs de lib/shipping, horaires de BODY_START_STORES.

import type { Family } from './merchandising'
import type { Reception } from './mondialRelay'
import type { Palier } from './paliers'
import { statutOuverture, type PlageHoraire } from './store-hours'

const OFFERT = /^(.+?) offert(e)?$/i

/** Nom sous la jauge : « Crunch Bar », « Livraison », « Shaker ». */
export function nomPalier(p: Pick<Palier, 'type' | 'libelle'>): string {
  return p.type === 'livraison' ? 'Livraison' : (p.libelle.match(OFFERT)?.[1] ?? p.libelle)
}

/**
 * Fin de « Plus que 12,40 € pour … » : l'accroche du métachamp, sinon tirée du
 * libellé (« Crunch Bar offerte » → « ta Crunch Bar offerte »). null si le
 * libellé n'a pas cette forme : on l'écrit alors tel quel après deux-points.
 */
export function accrochePalier(p: Pick<Palier, 'type' | 'libelle' | 'accroche'>): string | null {
  if (p.accroche) return p.accroche
  if (p.type === 'livraison') return 'la livraison offerte'
  const m = p.libelle.match(OFFERT)
  if (!m) return null
  const [, nom, feminin] = m
  const possessif = feminin && !/^[aeiouyhéèê]/i.test(nom) ? 'ta' : 'ton'
  // Un seul mot = nom commun (« shaker ») ; plusieurs = nom de produit, gardé tel quel.
  return `${possessif} ${nom.includes(' ') ? nom : nom.toLowerCase()} offert${feminin ?? ''}`
}

/**
 * Rappel avant « Commander » quand Shopify, laissé à lui-même, cocherait un autre
 * mode que celui du panier : il prend le moins cher et, à 0 € partout, le domicile
 * (commande #2409). Le site coche le bon mode (lib/livraison-paiement) ; ce rappel
 * reste vrai s'il n'y arrive pas. null : Shopify coche déjà le bon.
 */
export function rappelModeAuPaiement(reception: Reception | null, portOffert: boolean): string | null {
  if (reception === 'relais' && portOffert) return 'Vérifie au paiement\u00a0: Point relais (Mondial Relay) doit être coché.'
  if (reception === 'domicile' && !portOffert) return 'Vérifie au paiement\u00a0: Domicile (Colissimo) doit être coché.'
  return null
}

/** « Gratuit, immédiat » pendant l'ouverture, sinon « Gratuit, demain à 11 h ». */
export function delaiRetrait(hours: PlageHoraire[], now: Date): string {
  const { ouvert, libelle } = statutOuverture(hours, now)
  if (ouvert) return 'Gratuit, immédiat'
  const reprise = libelle.match(/ouvre (.+)$/)?.[1]
  return reprise ? `Gratuit, ${reprise.replace(/^à /, 'dès ')}` : 'Gratuit'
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
