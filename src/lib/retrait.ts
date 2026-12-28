// Retrait en boutique coché dans le panier (25/12/2026). Le reste de la livraison
// (point relais, domicile, livraison locale) se choisit au paiement Shopify : le
// panier ne le demande plus. Cette case reste : le retrait est le mode le plus
// demandé du site, et rien ne prouve qu'il soit proposé par les boutons de paiement
// express (Apple Pay…).

type Attribut = { key: string; value: string | null }

/** Clé lue par l'équipe sur la commande et par l'espace client (lib/compte). Ne pas la renommer. */
const CLE_RETRAIT = '__click_and_collect'
const CLE_BOUTIQUE = 'pickup_location_id'

export const estEnRetrait = (attributs: Attribut[] | null | undefined): boolean =>
  !!attributs?.some((a) => a.key === CLE_RETRAIT && a.value === 'true')

export const attributsRetrait = (oui: boolean, idBoutique: string): { key: string; value: string }[] => [
  { key: CLE_RETRAIT, value: oui ? 'true' : 'false' },
  { key: CLE_BOUTIQUE, value: oui ? idBoutique : '' },
]

/**
 * Attributs de l'ancien choix fait au panier (jusqu'au 25/12/2026) : retirés des
 * paniers enregistrés, sinon la commande porterait un point relais que le client
 * n'a pas choisi au paiement.
 */
const ANCIENS = ['_reception', 'Point relais Mondial Relay', 'Point relais (adresse)']
export const sansAncienRelais = <T extends { key: string }>(attributs: T[]): T[] | null =>
  attributs.some((a) => ANCIENS.includes(a.key)) ? attributs.filter((a) => !ANCIENS.includes(a.key)) : null

/** Mode que Shopify ouvre au paiement (préférence du panier). */
export const MODES_PAIEMENT = ['PICK_UP', 'PICKUP_POINT', 'SHIPPING'] as const
export type ModePaiement = (typeof MODES_PAIEMENT)[number]

/**
 * Mode voulu : retrait coché, sinon les points relais pour un client dont on connaît
 * l'adresse (Shopify refuse ce mode sans position), sinon « Expédier ».
 */
export const modeVoulu = (p: { retrait: boolean; carteSeule: boolean; relais: boolean }): ModePaiement =>
  p.carteSeule ? 'SHIPPING' : p.retrait ? 'PICK_UP' : p.relais ? 'PICKUP_POINT' : 'SHIPPING'

/** Mode à poser avant de partir au paiement ; null : déjà bon. */
export function modeAPoser(prefere: string[] | null | undefined, voulu: ModePaiement): ModePaiement | null {
  const actuel = prefere?.find((m) => m === 'PICK_UP' || m === 'PICKUP_POINT') ?? 'SHIPPING'
  return actuel === voulu ? null : voulu
}
