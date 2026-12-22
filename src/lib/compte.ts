// Espace client : ce qu'une commande et un mouvement de cagnotte disent au
// client. Pur, sans réseau. Testé dans compte.test.ts.
//
// La livraison (« livrée ») et « prête en boutique » ne sont lisibles qu'avec
// la connexion par code (lib/connexion-code). Avec un mot de passe, Shopify ne
// les donne pas : on ne les affiche jamais sans l'état reçu.

import { formatPoids } from './typo'

export interface Montant {
  amount: string
  currencyCode: string
}

export interface LigneCommande {
  title: string
  quantity: number
  currentQuantity?: number
  originalTotalPrice?: Montant
  discountAllocations?: { allocatedAmount: Montant }[]
  variant: {
    id?: string
    title?: string
    availableForSale?: boolean
    image: { url: string; altText: string | null; width: number; height: number } | null
    price: Montant
    product?: { handle: string; isGiftCard?: boolean } | null
  } | null
  /** Produit retiré du site : photo et parfum de l'achat (connexion par code). */
  photo?: { url: string; altText: string | null; width: number; height: number } | null
  choix?: string | null
}

export interface CommandeCompte {
  id: string
  orderNumber: number
  processedAt: string
  canceledAt?: string | null
  financialStatus: string
  fulfillmentStatus: string
  currentTotalPrice: Montant
  totalPrice?: Montant
  totalRefunded?: Montant
  totalShippingPrice?: Montant
  shippingDiscountAllocations?: { allocatedAmount: Montant }[]
  shippingAddress?: { city: string | null } | null
  customAttributes?: { key: string; value: string | null }[]
  /** Connexion par code : retrait et livraison donnés par Shopify. */
  retrait?: boolean
  livree?: boolean
  successfulFulfillments?: { trackingCompany: string | null; trackingInfo: { number: string | null; url: string | null }[] }[] | null
  lineItems: { nodes: LigneCommande[] }
}

const cents = (m?: Montant | null) => (m ? Math.round(parseFloat(m.amount) * 100) : 0)
const somme = (l?: { allocatedAmount: Montant }[]) => (l ?? []).reduce((s, a) => s + cents(a.allocatedAmount), 0)

/** Retrait : dit par Shopify, sinon choisi dans le panier (attribut posé par le tiroir). */
export const estRetrait = (c: Pick<CommandeCompte, 'customAttributes' | 'retrait'>) =>
  c.retrait ?? (c.customAttributes ?? []).some((a) => a.key === '__click_and_collect' && a.value === 'true')

const annulee = (c: CommandeCompte) => !!c.canceledAt || c.financialStatus === 'VOIDED'
const enAttente = (c: CommandeCompte) => ['PENDING', 'AUTHORIZED', 'PARTIALLY_PAID'].includes(c.financialStatus)
const PREPARATION = ['UNFULFILLED', 'PENDING_FULFILLMENT', 'OPEN', 'IN_PROGRESS', 'SCHEDULED', 'ON_HOLD', 'READY_FOR_DELIVERY']

/** « En préparation », « Expédiée », « Remboursée »… Jamais un code Shopify brut. */
export function statutCommande(c: CommandeCompte): string {
  if (annulee(c)) return 'Annulée'
  if (c.financialStatus === 'REFUNDED') return 'Remboursée'
  if (enAttente(c)) return 'Paiement en attente'
  const partiel = c.financialStatus === 'PARTIALLY_REFUNDED' ? ', remboursée en partie' : ''
  if (c.fulfillmentStatus === 'RESTOCKED') return `Retournée${partiel}`
  if (PREPARATION.includes(c.fulfillmentStatus)) return `En préparation${partiel}`
  if (c.fulfillmentStatus === 'READY_FOR_PICKUP') return `Prête en boutique${partiel}`
  if (c.livree && c.fulfillmentStatus === 'FULFILLED') return `Livrée${partiel}`
  const retrait = estRetrait(c)
  if (c.fulfillmentStatus === 'PARTIALLY_FULFILLED') return `${retrait ? 'Remise en partie' : 'Expédiée en partie'}${partiel}`
  if (c.fulfillmentStatus === 'FULFILLED') {
    // Sans adresse de livraison : achat au comptoir ou carte cadeau par e-mail.
    return `${retrait ? 'Remise en boutique' : c.shippingAddress ? 'Expédiée' : 'Terminée'}${partiel}`
  }
  return `En cours${partiel}`
}

export interface Suivi {
  titre: string
  detail: string
  etapes: { label: string; faite: boolean; courante: boolean }[]
  colis: { url: string; transporteur: string | null }[]
}

const JOURS_EN_ROUTE = 14

/** Le suivi d'une commande en cours, ou null (terminée, annulée, trop ancienne). */
export function suiviCommande(c: CommandeCompte, now: Date): Suivi | null {
  if (annulee(c) || c.financialStatus === 'REFUNDED' || enAttente(c)) return null
  const retrait = estRetrait(c)
  const produits = c.lineItems.nodes.map((l) => l.title)
  const quoi = produits.length > 1 ? `${produits[0]} et ${produits.length - 1} autre${produits.length > 2 ? 's' : ''}` : (produits[0] ?? '')
  const etapes = (courante: number, noms: string[]) => noms.map((label, i) => ({ label, faite: i <= courante, courante: i === courante }))
  if (PREPARATION.includes(c.fulfillmentStatus)) {
    return {
      titre: 'Ta commande est en préparation',
      detail: `${quoi}, ${retrait ? 'retrait à Coignières' : 'livraison'}`,
      etapes: etapes(1, ['Payée', 'En préparation', retrait ? 'Remise en boutique' : 'Expédiée']),
      colis: [],
    }
  }
  if (c.fulfillmentStatus === 'READY_FOR_PICKUP') {
    return {
      titre: 'Ta commande est prête',
      detail: `${quoi}, à retirer à Coignières`,
      etapes: etapes(1, ['Payée', 'Prête', 'Remise en boutique']),
      colis: [],
    }
  }
  if (c.livree) return null
  const expediee = ['FULFILLED', 'PARTIALLY_FULFILLED'].includes(c.fulfillmentStatus)
  const age = (now.getTime() - new Date(c.processedAt).getTime()) / 86_400_000
  // Shopify ne dit pas si le colis est arrivé : au-delà, la commande reste dans les achats.
  if (retrait || !expediee || !c.shippingAddress || age > JOURS_EN_ROUTE) return null
  const colis = (c.successfulFulfillments ?? []).flatMap((f) =>
    f.trackingInfo.flatMap((t) => (t.url?.startsWith('https://') ? [{ url: t.url, transporteur: f.trackingCompany }] : []))
  )
  return {
    titre: c.fulfillmentStatus === 'FULFILLED' ? 'Ta commande est partie' : 'Une partie de ta commande est partie',
    detail: quoi,
    etapes: etapes(2, ['Payée', 'Préparée', 'Expédiée']),
    colis,
  }
}

/** Payé pour cette ligne, toutes remises déduites (code compris). Sans le détail Shopify : prix du jour. */
export function payeLigne(l: LigneCommande): number {
  if (l.originalTotalPrice) return Math.max(0, cents(l.originalTotalPrice) - somme(l.discountAllocations))
  return cents(l.variant?.price) * l.quantity
}

/** Parfum et format : « Chocolat, 2,25 kg ». */
export function choixLigne(l: LigneCommande): string {
  const t = l.variant?.title ?? l.choix
  return !t || t === 'Default Title' ? '' : formatPoids(t.split(' / ').join(', '))
}

/** Lignes du total : ce que le client a payé, jamais le prix du jour. */
export function detailCommande(c: CommandeCompte): { label: string; cents: number; fort?: boolean }[] {
  const produits = c.lineItems.nodes.reduce((s, l) => s + (l.originalTotalPrice ? cents(l.originalTotalPrice) : payeLigne(l)), 0)
  const remises = c.lineItems.nodes.reduce((s, l) => s + somme(l.discountAllocations), 0)
  const rembourse = cents(c.totalRefunded)
  return [
    { label: 'Produits', cents: produits },
    ...(remises > 0 ? [{ label: 'Remises', cents: -remises }] : []),
    ...(c.totalShippingPrice && c.shippingAddress
      ? [{ label: 'Livraison', cents: Math.max(0, cents(c.totalShippingPrice) - somme(c.shippingDiscountAllocations)) }]
      : []),
    { label: 'Total payé', cents: cents(c.totalPrice ?? c.currentTotalPrice), fort: true },
    ...(rembourse > 0 ? [{ label: 'Remboursé', cents: -rembourse }] : []),
  ]
}

export interface MouvementCagnotte {
  type: string
  amountCents: number
  relatedCustomerFirstName: string | null
}

/**
 * Libellé et sens d'un mouvement. La base range des montants positifs, le sens
 * est dans le type : une annulation (`referral_revoke`) se retire toujours.
 */
export function mouvement(m: MouvementCagnotte): { label: string; cents: number } {
  const montant = Math.abs(m.amountCents)
  const qui = m.relatedCustomerFirstName ? ` (${m.relatedCustomerFirstName})` : ''
  switch (m.type) {
    case 'referral_commission':
      return { label: `Achat parrainé${qui}`, cents: montant }
    case 'referral_revoke':
      return { label: `Achat parrainé remboursé${qui}`, cents: -montant }
    case 'spend':
      return { label: 'Cagnotte utilisée', cents: -montant }
    case 'spend_reversal':
      return { label: 'Cagnotte rendue, commande remboursée', cents: montant }
    case 'earn':
      return { label: 'Cagnotte gagnée', cents: montant }
    case 'earn_reversal':
      return { label: 'Achat remboursé', cents: -montant }
    case 'welcome_bonus':
      return { label: 'Bonus de premier achat', cents: montant }
    case 'referral_bonus':
      return { label: `Parrainage${qui}`, cents: montant }
    case 'partner_commission':
      return { label: 'Vente avec ton code partenaire', cents: montant }
    case 'partner_revoke':
      return { label: 'Vente partenaire remboursée', cents: -montant }
    case 'partner_adjustment':
      return { label: 'Commission partenaire due', cents: montant }
    case 'expiry':
      return { label: 'Cagnotte expirée', cents: -montant }
    case 'import_credit':
      return { label: 'Crédit de bienvenue', cents: montant }
    default:
      return { label: 'Correction', cents: m.amountCents }
  }
}

/** « 06 •• •• •• 42 », à partir d'un numéro E.164 français ; sinon les deux derniers chiffres. */
export function numeroMasque(phone: string | null | undefined): string | null {
  const chiffres = (phone ?? '').replace(/\D/g, '')
  if (chiffres.length < 8) return null
  const debut = chiffres.startsWith('33') ? `0${chiffres[2]} ` : ''
  return `${debut}•• •• •• ${chiffres.slice(-2)}`
}
