// ============================================================
// LIVRAISON — SOURCE UNIQUE DE VÉRITÉ
// ============================================================
// Toute mention de tarif/délai de livraison sur le site DOIT venir d'ici :
// FAQ (+ JSON-LD FAQPage), /livraison, JSON-LD Product (shippingDetails),
// seuil franco du panier et du cross-sell.
//
// Tarifs décidés le 25/12/2026, identiques à ceux de Shopify : le domicile est
// un tarif d'expédition (Réglages → Expédition), le point relais vient du module
// natif « Points de retrait » (Mondial Relay et Chronopost), que le client choisit
// au paiement. Changer un montant : ici ET dans Shopify, le même jour, sans jamais
// afficher moins cher que ce que Shopify demande. Le métachamp des cadeaux
// (lib/paliers) ne porte plus aucun seuil de livraison.
// Livraison locale 8,99 € (rayon 10 km, payante quel que soit le montant) :
// reprise de la politique d'expédition Shopify du 2026-10-06.

export interface ShippingMethod {
  key: 'point_relais' | 'colissimo' | 'click_and_collect' | 'local_delivery'
  label: string
  priceCents: number
  /** Offert à partir de ce montant de produits, après remises, hors carte cadeau. */
  freeFromCents?: number
  /** Jours ouvrés [min, max] de transit. null = retrait immédiat (C&C). */
  transitDays: [number, number] | null
  /** Texte délai affichable, dérivé de transitDays. */
  delayLabel: string
}

/** Même délai annoncé pour Mondial Relay et Chronopost (Gestion, 25/12/2026) ; Chronopost n'est pas encore mesuré. */
export const POINT_RELAIS: ShippingMethod = {
  key: 'point_relais',
  label: 'Point relais',
  priceCents: 590,
  freeFromCents: 7000,
  transitDays: [2, 3],
  delayLabel: '2 à 3 jours ouvrés',
}
export const RESEAUX_RELAIS = 'Mondial Relay ou Chronopost'

export const COLISSIMO: ShippingMethod = {
  key: 'colissimo',
  label: 'Colissimo à domicile',
  priceCents: 890,
  freeFromCents: 11000,
  transitDays: [2, 4],
  delayLabel: '2 à 4 jours ouvrés',
}

export const CLICK_AND_COLLECT: ShippingMethod = {
  key: 'click_and_collect',
  label: 'Click & Collect',
  priceCents: 0,
  transitDays: null,
  delayLabel: 'Prêt sous 2h',
}

/**
 * Promesse de retrait en boutique (08/10/2026) : IMMÉDIAT pour un produit en
 * stock à Coignières, aux heures d'ouverture ; commande passée hors horaires :
 * prête dès l'ouverture (11 h). Sans stock en boutique, aucune promesse
 * d'immédiateté (elle serait fausse) : la fiche produit n'affiche « retrait
 * immédiat » que si le stock boutique de la variante est positif. Les textes
 * légaux lus depuis Shopify (CGV, politique d'expédition) gardent « sous 2 h »
 * comme délai maximum (CLICK_AND_COLLECT.delayLabel).
 */
export const PICKUP_PROMISE = {
  /** Mention courte : bandeaux, puces, pied de page. */
  court: 'Retrait immédiat si en stock',
  /** Phrase complète, pages d'information. */
  long: "Retrait immédiat en boutique pour les produits en stock, aux heures d'ouverture",
  /** Fiche produit, variante en stock à Coignières. */
  enStock: "Retrait immédiat à Coignières, aux heures d'ouverture",
  /** Commande passée en dehors des horaires. */
  horsHoraires: "Commande passée en dehors des horaires : prête dès l'ouverture, à 11 h.",
} as const

// Livrée par la boutique, en main propre, du lundi au samedi entre 19 h et
// 21 h : le soir même pour une commande passée avant 17 h, sinon le lendemain
// soir. JAMAIS offerte, quel que soit le montant. Zone limitée à ~10 km :
// ne pas l'ajouter au JSON-LD Product (shippingDetails = toute la France).
export const LIVRAISON_LOCALE: ShippingMethod = {
  key: 'local_delivery',
  label: 'Livraison locale',
  priceCents: 899,
  transitDays: [0, 1],
  delayLabel: 'Le soir même si tu commandes avant\u00a017\u00a0h',
}

/** Préparation de commande (handling) pour le JSON-LD Product. */
export const HANDLING_DAYS: [number, number] = [0, 1]

/** "5,90 €" (espace insécable avant €) : format court FR pour les textes marketing. */
export function formatShippingPrice(cents: number): string {
  const euros = cents / 100
  return `${euros.toFixed(2).replace('.', ',').replace(',00', '')}\u00a0€`
}

/** « dès 70 € » */
export const RELAIS_OFFERT = `dès ${formatShippingPrice(POINT_RELAIS.freeFromCents!)}`
/** « dès 110 € » */
export const DOMICILE_OFFERT = `dès ${formatShippingPrice(COLISSIMO.freeFromCents!)}`
export const PRIX_RELAIS = formatShippingPrice(POINT_RELAIS.priceCents)
export const PRIX_DOMICILE = formatShippingPrice(COLISSIMO.priceCents)

/** Les deux tarifs et leurs seuils, en deux phrases. */
export const TARIFS_LIVRAISON = `Point relais ${PRIX_RELAIS}, offert ${RELAIS_OFFERT}. Domicile ${PRIX_DOMICILE}, offert ${DOMICILE_OFFERT}.`
/** Après « livraison » : « offerte dès 70 € en point relais et 110 € à domicile ». */
export const LIVRAISON_OFFERTE = `offerte ${RELAIS_OFFERT} en point relais et ${formatShippingPrice(COLISSIMO.freeFromCents!)} à domicile`
