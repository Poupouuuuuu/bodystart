import { CHAMP_MASQUE } from '@/lib/variantes-masquees'

// Toutes les variantes, champs minimaux : prix, parfums et formats de la carte,
// calculés côté serveur (withCardPrice) puis réduits. Un seul texte pour toutes
// les requêtes de cartes : sans selectedOptions ni image, la carte perd ses
// parfums sans la moindre erreur (vu sur l'aperçu de l'accueil le 22/12/2026).
export const VARIANTES_CARTE = `
    prixVariantes: variants(first: 100) {
      nodes {
        # id et currentlyNotInStock : pastille « Offerte dès … » et produit
        # tout à 0 (lib/carte-produit), calculés côté serveur puis retirés.
        id
        availableForSale
        currentlyNotInStock
        ${CHAMP_MASQUE}
        # Parfums et formats choisis sur la carte (lib/choix-carte).
        selectedOptions {
          name
          value
        }
        image {
          url
        }
        price {
          amount
          currencyCode
        }
        compareAtPrice {
          amount
          currencyCode
        }
      }
    }
`

export const PRODUCT_CARD_FRAGMENT = `
  fragment ProductCard on Product {
    id
    handle
    title
    tags
    vendor
    productType
    # Carte cadeau : hors blocs automatiques, choix du montant sur la fiche (lib/carte-cadeau).
    isGiftCard
    availableForSale
    # createdAt : sert au tri client « Nouveautés » de /products (le fetch
    # serveur est en BEST_SELLING, l'ordre de création n'y est plus implicite)
    # et à la pastille « Nouveau » des cartes (lib/carte-produit).
    createdAt
    # Format et nombre de parfums des cartes : réduits côté serveur à une
    # ligne courte (withCardPrice), jamais envoyés tels quels au navigateur.
    optionsCarte: options(first: 3) {
      name
      optionValues {
        name
      }
    }
    formatMeta: metafield(namespace: "custom", key: "format") {
      value
    }
    featuredImage {
      url
      altText
      width
      height
    }
    priceRange {
      minVariantPrice {
        amount
        currencyCode
      }
      maxVariantPrice {
        amount
        currencyCode
      }
    }
    collections(first: 5) {
      nodes {
        handle
        title
      }
    }
    ${VARIANTES_CARTE}
    variants(first: 2) {
      # first: 2 (et pas 1) : le « + » des cartes doit savoir si le produit a
      # PLUSIEURS variantes (nodes.length > 1) pour ne jamais ajouter la 1re à
      # l'aveugle. Le prix affiché vient de prixVariantes, jamais de nodes[0].
      nodes {
        id
        title
        availableForSale
        quantityAvailable
        price {
          amount
          currencyCode
        }
        compareAtPrice {
          amount
          currencyCode
        }
      }
    }
  }
`

export const GET_PRODUCTS = `
  ${PRODUCT_CARD_FRAGMENT}
  query GetProducts($first: Int!, $after: String, $sortKey: ProductSortKeys, $reverse: Boolean, $query: String) {
    products(first: $first, after: $after, sortKey: $sortKey, reverse: $reverse, query: $query) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        ...ProductCard
      }
    }
  }
`

// Index de la recherche du site (lib/recherche) : tout le catalogue publié,
// dans l'ordre des meilleures ventes, avec le début de la description
// (dernier recours de la recherche) et toutes les variantes (parfums,
// formats : « whey vanille »).
export const INDEX_RECHERCHE = `
  ${PRODUCT_CARD_FRAGMENT}
  query IndexRecherche($first: Int!, $after: String) {
    products(first: $first, after: $after, sortKey: BEST_SELLING) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        ...ProductCard
        description(truncateAt: 400)
        variantes: variants(first: 100) {
          nodes {
            id
            title
            availableForSale
            ${CHAMP_MASQUE}
            price {
              amount
              currencyCode
            }
            compareAtPrice {
              amount
              currencyCode
            }
          }
        }
      }
    }
  }
`

// Tableau comparatif d'une famille (lib/comparatif) : seulement ce qu'il lit.
export const FICHES_COMPARABLES = `
  query FichesComparables($query: String!) {
    products(first: 50, sortKey: BEST_SELLING, query: $query) {
      nodes {
        handle
        title
        format: metafield(namespace: "custom", key: "format") {
          value
        }
        valeurs: metafield(namespace: "custom", key: "valeurs_nutritionnelles") {
          value
        }
        variants(first: 100) {
          nodes {
            id
            availableForSale
            ${CHAMP_MASQUE}
            price {
              amount
            }
            selectedOptions {
              name
              value
            }
          }
        }
      }
    }
  }
`

export const GET_PRODUCT_BY_HANDLE = `
  query GetProductByHandle($handle: String!) {
    product(handle: $handle) {
      id
      handle
      availableForSale
      title
      description
      descriptionHtml
      tags
      vendor
      productType
      isGiftCard
      seo {
        title
        description
      }
      featuredImage {
        url
        altText
        width
        height
      }
      images(first: 20) {
        nodes {
          url
          altText
          width
          height
        }
      }
      variants(first: 100) {
        nodes {
          id
          title
          availableForSale
          currentlyNotInStock
          quantityAvailable
          ${CHAMP_MASQUE}
          sku
          barcode
          image {
            url
            altText
            width
            height
          }
          price {
            amount
            currencyCode
          }
          compareAtPrice {
            amount
            currencyCode
          }
          selectedOptions {
            name
            value
          }
          requiresComponents
          components(first: 12) {
            nodes {
              quantity
              productVariant {
                id
                title
                image {
                  url
                  altText
                  width
                  height
                }
                product {
                  id
                  handle
                  title
                  featuredImage {
                    url
                    altText
                    width
                    height
                  }
                  metafields(identifiers: [
                    { namespace: "custom", key: "format" }
                  ]) {
                    namespace
                    key
                    value
                    type
                  }
                }
              }
            }
          }
        }
      }
      priceRange {
        minVariantPrice {
          amount
          currencyCode
        }
        maxVariantPrice {
          amount
          currencyCode
        }
      }
      collections(first: 1) {
        nodes {
          handle
          title
        }
      }
      metafields(identifiers: [
        { namespace: "custom", key: "composition" },
        { namespace: "custom", key: "conseils_d_utilisation" },
        { namespace: "custom", key: "valeurs_nutritionnelles" },
        { namespace: "custom", key: "ingredients" },
        { namespace: "custom", key: "usage" },
        { namespace: "custom", key: "nutrition_facts" },
        { namespace: "custom", key: "format" },
        { namespace: "custom", key: "allergenes" },
        { namespace: "reviews", key: "rating" },
        { namespace: "reviews", key: "rating_count" }
      ]) {
        namespace
        key
        value
        type
      }
    }
  }
`

// Champs des cartes de l'accueil (meilleures ventes, vedettes), AVEC les
// composants de bundle (cross-sell). Requêtes dédiées (pas le fragment
// ProductCard partagé) : on n'ajoute PAS les composants au fragment global,
// sinon la requête catalogue (first:250) exploserait le coût Storefront.
const CHAMPS_CARTE_ACCUEIL = `
        id
        handle
        title
        tags
        vendor
        productType
        isGiftCard
        availableForSale
        # Pastille « Nouveau », format et parfums des cartes (cf. PRODUCT_CARD_FRAGMENT).
        createdAt
        optionsCarte: options(first: 3) {
          name
          optionValues {
            name
          }
        }
        formatMeta: metafield(namespace: "custom", key: "format") {
          value
        }
        featuredImage {
          url
          altText
          width
          height
        }
        priceRange {
          minVariantPrice {
            amount
            currencyCode
          }
          maxVariantPrice {
            amount
            currencyCode
          }
        }
        collections(first: 5) {
          nodes {
            handle
            title
          }
        }
        ${VARIANTES_CARTE}
        variants(first: 2) {
          # first: 2 (et pas 1), comme PRODUCT_CARD_FRAGMENT : le quick-add
          # « + » de ProductCardShop (home best-sellers) doit savoir si le
          # produit a PLUSIEURS variantes (nodes.length > 1) pour renvoyer
          # vers la fiche (choix de saveur) au lieu d'ajouter la 1re à
          # l'aveugle. Les consommateurs n'utilisent que nodes[0] pour le
          # prix et les composants de bundle.
          nodes {
            id
            title
            availableForSale
            quantityAvailable
            price {
              amount
              currencyCode
            }
            compareAtPrice {
              amount
              currencyCode
            }
            requiresComponents
            components(first: 12) {
              nodes {
                quantity
                productVariant {
                  id
                  title
                  image {
                    url
                    altText
                    width
                    height
                  }
                  product {
                    id
                    handle
                    title
                    featuredImage {
                      url
                      altText
                      width
                      height
                    }
                  }
                }
              }
            }
          }
        }
`

// Featured = 20 meilleures ventes (CrossSellV2 l'utilise en repli).
export const GET_FEATURED_PRODUCTS = `
  query GetFeaturedProducts {
    products(first: 20, sortKey: BEST_SELLING) {
      nodes {
${CHAMPS_CARTE_ACCUEIL}
      }
    }
  }
`

// Produits mis en avant sur l'accueil (metafield bodystart.accueil_vedettes),
// par handle : un alias par produit, dans l'ordre. null pour un produit non
// publié sur le site (Storefront).
export function requeteProduitsParHandles(n: number): string {
  const variables = Array.from({ length: n }, (_, i) => `$h${i}: String!`).join(', ')
  const produits = Array.from({ length: n }, (_, i) => `p${i}: product(handle: $h${i}) { ${CHAMPS_CARTE_ACCUEIL} }`).join('\n')
  return `query ProduitsAccueil(${variables}) { ${produits} }`
}

// Mêmes champs, par identifiant (complément des vedettes : meilleures ventes
// en chiffre d'affaires, lib/shopify/vedettes). null si non publié.
export const GET_PRODUITS_PAR_IDS = `
  query ProduitsParIds($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on Product {
${CHAMPS_CARTE_ACCUEIL}
      }
    }
  }
`

// Sitemap : adresse et date de dernière modification de chaque fiche publiée
// (lastmod réel au lieu de la date de génération), + de quoi repérer un pack.
export const GET_SITEMAP_PRODUCTS = `
  query SitemapProducts($first: Int!, $after: String) {
    products(first: $first, after: $after, sortKey: BEST_SELLING) {
      pageInfo { hasNextPage endCursor }
      nodes { handle updatedAt productType tags variants(first: 1) { nodes { id } } }
    }
  }
`

// Coffrets de Noël (tag coffret-noel) pour la page /coffrets-noel et le bloc
// de l'accueil : mêmes champs que les cartes packs (PackCardV2), composants
// compris. Requête dédiée et bornée (first: 12), comme GET_FEATURED_PRODUCTS.
// Les produits UNLISTED n'y figurent pas (Storefront : jamais dans `products`).
export const GET_COFFRETS = `
  query GetCoffrets($query: String!) {
    products(first: 12, query: $query, sortKey: PRICE) {
      nodes {
        id
        handle
        availableForSale
        title
        description
        tags
        vendor
        productType
        featuredImage {
          url
          altText
          width
          height
        }
        priceRange {
          minVariantPrice {
            amount
            currencyCode
          }
        }
        variants(first: 1) {
          nodes {
            id
            availableForSale
            price {
              amount
              currencyCode
            }
            compareAtPrice {
              amount
              currencyCode
            }
            requiresComponents
            components(first: 12) {
              nodes {
                quantity
                productVariant {
                  id
                  title
                  image {
                    url
                    altText
                    width
                    height
                  }
                  product {
                    id
                    handle
                    title
                    featuredImage {
                      url
                      altText
                      width
                      height
                    }
                  }
                }
              }
            }
          }
        }
        metafields(identifiers: [
          { namespace: "custom", key: "composition" }
        ]) {
          namespace
          key
          value
          type
        }
      }
    }
  }
`
