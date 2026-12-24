import type { CardPrice, PrixVariante } from '@/lib/product-price'
import type { OptionCarte, ResumeCarte } from '@/lib/carte-produit'
// ============================================================
// TYPES SHOPIFY — BodyStart
// ============================================================

export interface ShopifyImage {
  url: string
  altText: string | null
  width: number
  height: number
}

export interface ShopifyMoney {
  amount: string
  currencyCode: string
}

export interface ShopifyBundleComponent {
  quantity: number
  productVariant: {
    id: string
    title: string
    // Image variant-specific (ex: Iso Zero chocolat aura sa propre photo).
    // Si null, fallback sur product.featuredImage cote helper.
    image: ShopifyImage | null
    product: {
      id: string
      handle: string
      title: string
      featuredImage: ShopifyImage | null
      // Metafields produit du composant (au moins custom.format pour
      // afficher le grammage dans le label du selecteur de la fiche pack).
      metafields?: (ShopifyMetafield | null)[]
    }
  }
}

export interface ShopifyProductVariant {
  id: string
  title: string
  availableForSale: boolean
  /** Vendable sans stock (vente après rupture). Fiche produit et prix de carte. */
  currentlyNotInStock?: boolean | null
  quantityAvailable: number
  price: ShopifyMoney
  compareAtPrice: ShopifyMoney | null
  image?: ShopifyImage | null
  /** Metafield bodystart.masquer_site (lib/variantes-masquees), fiche produit seulement. */
  masque?: { value: string } | null
  // Fiche produit seulement (GET_PRODUCT_BY_HANDLE) : identifiants du schéma Product.
  sku?: string | null
  barcode?: string | null
  selectedOptions: {
    name: string
    value: string
  }[]
  // Bundles : presents uniquement si la variante est un bundle
  // (Shopify Bundles app). requiresComponents = true alors.
  requiresComponents?: boolean
  components?: {
    nodes: ShopifyBundleComponent[]
  }
}

export interface ShopifyProduct {
  id: string
  handle: string
  title: string
  description?: string
  descriptionHtml?: string
  tags: string[]
  vendor: string
  productType: string
  /** Carte cadeau Shopify (lib/carte-cadeau). Absent des listes quand c'est faux. */
  isGiftCard?: boolean
  // Agrégat Storefront : true si AU MOINS une variante est disponible.
  // false = toutes les variantes épuisées → badge « Épuisé » sur les cartes.
  availableForSale?: boolean
  // ISO 8601 — présent via PRODUCT_CARD_FRAGMENT (tri « Nouveautés » client).
  createdAt?: string
  featuredImage: ShopifyImage | null
  images?: {
    nodes: ShopifyImage[]
  }
  variants: {
    nodes: ShopifyProductVariant[]
  }
  priceRange: {
    minVariantPrice: ShopifyMoney
    maxVariantPrice: ShopifyMoney
  }
  collections?: {
    nodes: { handle: string; title: string }[]
  }
  metafields?: ShopifyMetafield[]
  /** Prix de carte calculé côté serveur sur toutes les variantes (lib/product-price). */
  cardPrice?: CardPrice | null
  /** Variantes brutes pour ce calcul : retirées avant d'envoyer le produit aux composants. */
  prixVariantes?: { nodes: PrixVariante[] }
  /** Format, nombre de parfums, « Nouveau » des cartes (lib/carte-produit), calculés côté serveur. */
  carte?: ResumeCarte | null
  /** Options et métachamp format bruts de ce calcul : retirés comme prixVariantes. */
  optionsCarte?: OptionCarte[]
  formatMeta?: { value?: string | null } | null
  // Champs SEO dédiés Shopify (Storefront API). Nullables si non remplis.
  seo?: {
    title: string | null
    description: string | null
  }
}

export interface ShopifyMetafield {
  namespace: string
  key: string
  value: string
  type: string
}

export interface ShopifyCollection {
  id: string
  handle: string
  title: string
  description: string
  image: ShopifyImage | null
  products: {
    nodes: ShopifyProduct[]
  }
}

// Inventory par location (Click & Collect)
export interface ShopifyLocation {
  id: string
  name: string
  address: {
    address1: string
    city: string
    zip: string
  }
}

export interface InventoryLevel {
  location: ShopifyLocation
  available: number
}

// Cart
export interface CartItem {
  id: string
  quantity: number
  merchandise: {
    id: string
    title: string
    product: {
      id: string
      handle: string
      title: string
      /** Famille du produit (suggestions du panier, cf. lib/merchandising). */
      productType?: string
      tags?: string[]
      /** Carte cadeau Shopify : une par commande, hors livraison (lib/carte-cadeau). */
      isGiftCard?: boolean
      featuredImage: ShopifyImage | null
    }
    price: ShopifyMoney
    /** Photo du parfum choisi ; Shopify rend celle du produit s'il n'y en a pas. */
    image?: ShopifyImage | null
    selectedOptions: {
      name: string
      value: string
    }[]
    // Composants du bundle (présent uniquement si la merchandise est un
    // bundle Shopify). Repli visuel pour la vignette panier quand le
    // bundle n'a pas de featuredImage.
    components?: {
      nodes: {
        productVariant: {
          image: ShopifyImage | null
          product: {
            title: string
            featuredImage: ShopifyImage | null
          }
        }
      }[]
    } | null
  }
  /** Attributs de ligne (dont `_cadeau`, cf. lib/paliers). */
  attributes?: { key: string; value: string | null }[]
  cost: {
    /** Avant remises de ligne. */
    subtotalAmount?: ShopifyMoney
    totalAmount: ShopifyMoney
  }
  /** Remises appliquées à la ligne (remise automatique d'un cadeau, codes produit). */
  discountAllocations?: { discountedAmount: ShopifyMoney; title?: string; code?: string }[]
}

export interface CartDiscountCode {
  code: string
  applicable: boolean
}

export interface ShopifyCart {
  id: string
  checkoutUrl: string
  buyerIdentity?: { email: string | null; preferences?: { delivery?: { deliveryMethod?: string[] | null } | null } | null } | null
  /** Vide tant que le panier n'a pas d'adresse (lib/livraison-paiement). */
  deliveryGroups?: {
    nodes: {
      id: string
      selectedDeliveryOption: { handle: string; title: string | null; estimatedCost: ShopifyMoney } | null
      deliveryOptions: { handle: string; title: string | null }[]
    }[]
  }
  totalQuantity: number
  lines: {
    nodes: CartItem[]
  }
  cost: {
    subtotalAmount: ShopifyMoney
    totalAmount: ShopifyMoney
  }
  discountCodes: CartDiscountCode[]
  // Montants déduits par remise (code présent si remise par code promo).
  discountAllocations?: { discountedAmount: ShopifyMoney; code?: string }[]
  // Attributs personnalisés (dont le point relais Mondial Relay).
  attributes?: { key: string; value: string | null }[]
}

// Blog
export interface ShopifyArticle {
  id: string
  handle: string
  title: string
  excerpt?: string
  excerptHtml?: string
  contentHtml?: string
  publishedAt: string
  image?: {
    url: string
    altText: string | null
    width: number
    height: number
  }
  author: { name: string }
  tags: string[]
}

export interface ShopifyBlog {
  id: string
  handle: string
  title: string
  articles: { nodes: ShopifyArticle[] }
}

// Boutiques BodyStart (Click & Collect)
export interface BodyStartStore {
  id: string
  name: string
  shopifyLocationId: string
  isActive: boolean
  address: string
  city: string
  phone: string
  hours: {
    day: string
    open: string
    close: string
  }[]
}

export const BODY_START_STORES: BodyStartStore[] = [
  {
    id: 'boutique-coignieres',
    name: 'BodyStart Nutrition, Coignières',
    // ID Shopify de l'emplacement "BodyStart Coignières" sur le store
    // bodystart-nutrition-2 (mis a jour 2026-05-26 : l'ancien
    // 114075795838 pointait vers une location obsolete, le stock
    // affichait toujours "Indisponible en boutique" malgre 50 unites
    // reelles activees par Click & Collect).
    shopifyLocationId: 'gid://shopify/Location/119350657366',
    isActive: true,
    address: '8 Rue du Pont des Landes',
    city: '78310 Coignières',
    phone: '07 61 84 75 80',
    // Ouvert du lundi au samedi, FERMÉ le dimanche (MAJ 2026-07). Détaillé par
    // jour (nom FR exact) : StoreStatusV2 mappe le jour courant (Europe/Paris)
    // sur ces entrées pour son statut « ouvert/fermé » en direct. L'entrée
    // Dimanche 'Fermé' est explicite (le widget filtre open==='Fermé').
    hours: [
      { day: 'Lundi', open: '11:00', close: '19:00' },
      { day: 'Mardi', open: '11:00', close: '19:00' },
      { day: 'Mercredi', open: '11:00', close: '19:00' },
      { day: 'Jeudi', open: '11:00', close: '19:00' },
      { day: 'Vendredi', open: '11:00', close: '19:00' },
      { day: 'Samedi', open: '11:00', close: '19:00' },
      { day: 'Dimanche', open: 'Fermé', close: 'Fermé' },
    ],
  },
]

