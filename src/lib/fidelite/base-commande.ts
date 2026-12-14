/**
 * Carte de fidélité BodyStart : base de la cagnotte d'une commande Shopify
 * (projet de CGV 12.2, 14/12/2026).
 *
 * « La cagnotte se calcule sur le payé produits, après remises, hors
 * livraison, hors part payée en cagnotte, hors cartes cadeaux. »
 *
 * Lecture retenue :
 *   - payé produits après remises : prix × quantité de chaque ligne, moins
 *     toutes les remises réparties sur la ligne (codes, remises automatiques,
 *     cadeaux des paliers, remise sur la commande répartie par Shopify) ;
 *   - hors livraison : les lignes de livraison ne sont pas lues ;
 *   - hors cartes cadeaux : une carte cadeau achetée n'est pas un produit
 *     (ligne exclue), et la part payée avec une carte cadeau est retirée ;
 *   - hors part payée en cagnotte : quel que soit le choix du point 3.3,
 *     c'est déjà couvert. En remise, la cagnotte est une remise répartie sur
 *     les lignes ; en carte cadeau, c'est un paiement en carte cadeau.
 *
 * Choix prudents, à faire confirmer :
 *   - tout paiement en carte cadeau est retiré de la base produits, même s'il
 *     a pu couvrir la livraison ;
 *   - seuls les paiements réussis (vente ou encaissement) comptent ; les
 *     remboursements passent par fidelite_retour, jamais par ici.
 *
 * Montants TTC, tels que payés (boutique en prix taxes incluses). Fonction
 * pure, sans réseau : le payload est celui du webhook orders/paid (format
 * REST). Les transactions n'y figurent pas : l'appelant les lit (REST ou
 * GraphQL Admin) quand la commande a été payée en carte cadeau.
 */
import { moneyStringToCents } from '@/lib/loyalty/parse-shopify-order'

type Montant = string | number | null | undefined

export type LigneCommandeShopify = {
  price?: Montant
  quantity?: number | null
  gift_card?: boolean | null
  discount_allocations?: Array<{ amount?: Montant } | null> | null
  /** Ancien champ, lu seulement si discount_allocations est absent. */
  total_discount?: Montant
}

export type CommandeShopify = {
  line_items?: Array<LigneCommandeShopify | null> | null
  subtotal_price?: Montant
  payment_gateway_names?: Array<string | null> | null
}

/** Transaction de paiement, au format REST (amount) ou GraphQL (amountSet). */
export type TransactionShopify = {
  gateway?: string | null
  kind?: string | null
  status?: string | null
  amount?: Montant
  amountSet?: { shopMoney?: { amount?: Montant } | null } | null
}

export type OptionsBase = {
  /**
   * Compter la part payée en carte cadeau (false par défaut, interprétation c
   * validée par Digital le 14/12). Ne vaut que si la cagnotte est une remise
   * (point 3.3) : en carte cadeau, elle serait comptée avec.
   */
  compterPayeEnCarteCadeau?: boolean
}

export type DetailBase = {
  /** Base de la cagnotte, en centimes, jamais négative. */
  baseCents: number
  /** Lignes produits (hors cartes cadeaux), après remises. */
  produitsCents: number
  /** Remises réparties sur ces lignes. */
  remisesCents: number
  /** Cartes cadeaux achetées dans la commande, exclues. */
  cartesCadeauAcheteesCents: number
  /** Part payée en carte cadeau, retirée de la base (0 si comptée). */
  payeEnCarteCadeauCents: number
  /**
   * subtotal_price moins la somme des lignes calculée ici (null sans
   * subtotal_price). Autre chose que 0 signale un payload inattendu.
   */
  ecartSousTotalCents: number | null
}

export class ErreurBaseCommande extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ErreurBaseCommande'
  }
}

const PASSERELLE_CARTE_CADEAU = 'gift_card'
const PAIEMENTS_COMPTES = new Set(['sale', 'capture'])

/** Quantité entière positive, 0 sinon. */
export function quantiteLigne(q: number | null | undefined): number {
  return typeof q === 'number' && Number.isInteger(q) && q > 0 ? q : 0
}

/**
 * Ligne après remises : prix × quantité, moins les remises réparties sur la
 * ligne (bornées au brut). Même lecture pour le crédit et pour les retours.
 */
export function netLigneCents(ligne: LigneCommandeShopify): { netCents: number; remiseCents: number } {
  const brut = moneyStringToCents(ligne.price) * quantiteLigne(ligne.quantity)
  const remise = Array.isArray(ligne.discount_allocations)
    ? ligne.discount_allocations.reduce((s, a) => s + moneyStringToCents(a?.amount), 0)
    : moneyStringToCents(ligne.total_discount)
  const remiseCents = Math.min(remise, brut)
  return { netCents: brut - remiseCents, remiseCents }
}

/** La commande a-t-elle été payée (en partie) en carte cadeau ? */
export function payeeEnCarteCadeau(commande: CommandeShopify): boolean {
  return (commande.payment_gateway_names ?? []).some(
    (p) => typeof p === 'string' && p.trim().toLowerCase() === PASSERELLE_CARTE_CADEAU
  )
}

/** Total payé en carte cadeau : ventes et encaissements réussis. */
export function montantPayeEnCarteCadeauCents(transactions: TransactionShopify[]): number {
  let total = 0
  for (const t of transactions) {
    if (!t) continue
    if ((t.gateway ?? '').trim().toLowerCase() !== PASSERELLE_CARTE_CADEAU) continue
    if (!PAIEMENTS_COMPTES.has((t.kind ?? '').trim().toLowerCase())) continue
    if ((t.status ?? '').trim().toLowerCase() !== 'success') continue
    total += moneyStringToCents(t.amountSet?.shopMoney?.amount ?? t.amount)
  }
  return total
}

/**
 * Base de la cagnotte d'une commande (CGV 12.2).
 *
 * `transactions` : null si elles n'ont pas été lues. Elles sont exigées quand
 * la commande a été payée en carte cadeau (sinon la base serait trop haute).
 */
export function baseDeCagnotte(
  commande: CommandeShopify,
  transactions: TransactionShopify[] | null = null,
  options: OptionsBase = {}
): DetailBase {
  let produitsCents = 0
  let remisesCents = 0
  let cartesCadeauAcheteesCents = 0

  for (const ligne of commande.line_items ?? []) {
    if (!ligne) continue
    const { netCents, remiseCents } = netLigneCents(ligne)
    if (ligne.gift_card === true) {
      cartesCadeauAcheteesCents += netCents
    } else {
      produitsCents += netCents
      remisesCents += remiseCents
    }
  }

  let payeEnCarteCadeauCents = 0
  if (!options.compterPayeEnCarteCadeau && payeeEnCarteCadeau(commande)) {
    if (transactions === null) {
      throw new ErreurBaseCommande(
        'Commande payée en carte cadeau : transactions requises pour calculer la base'
      )
    }
    payeEnCarteCadeauCents = montantPayeEnCarteCadeauCents(transactions)
  }

  const sousTotal = commande.subtotal_price
  const ecartSousTotalCents =
    sousTotal === null || sousTotal === undefined || sousTotal === ''
      ? null
      : moneyStringToCents(sousTotal) - (produitsCents + cartesCadeauAcheteesCents)

  return {
    baseCents: Math.max(0, produitsCents - payeEnCarteCadeauCents),
    produitsCents,
    remisesCents,
    cartesCadeauAcheteesCents,
    payeEnCarteCadeauCents,
    ecartSousTotalCents,
  }
}
