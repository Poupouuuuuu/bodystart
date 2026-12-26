import { NextResponse } from 'next/server'
import { getProductByHandle, getProducts } from '@/lib/shopify'
import { creatineAProposer, familyOf, isAutoPromotable } from '@/lib/merchandising'
import { idNumerique } from '@/lib/paliers'
import { MARQUE_HORS_ACCUEIL } from '@/lib/vedettes'
import { lirePaliers } from '@/lib/paliers/serveur'
import { estCanette, variantesCadeaux } from '@/lib/paliers/suggestion'
import type { Barre } from '@/lib/livraison-panier'
import type { ShopifyProduct } from '@/lib/shopify/types'

// Cross-sell du panier (« Tu peux ajouter ») — best-sellers publiés en
// ligne. Fetché EN LAZY par le CartDrawer à la 1re ouverture du panier (rien
// dans le bundle initial ni le layout → CWV préservés). Réponse cachée au CDN.
//
// PARTI PRIS CONVERSION : on ne retient QUE les produits MONO-VARIANTE et
// achetables → ajout rapide direct dans le panier, SANS jamais faire sortir le
// client du tunnel d'achat (pas de « choisir une saveur » qui ferme le panier).
// Ça écarte aussi de facto tout risque de désync saveur/variante. On balaie
// large (60 best-sellers) pour avoir assez de candidats mono-variante.
// Marques exclues des blocs automatiques et OstroVit (demande de Gestion,
// 22/12/2026) retirées ; chaque article porte sa famille, le tiroir écarte
// celles déjà présentes au panier (lib/merchandising).
//
// `creatine` (23/12/2026) : proposée d'abord quand une protéine ou un gainer est
// au panier sans créatine (lib/panier-affichage, creatineDuPanier).
//
// `petits` (28/11/2026) : articles peu chers pour la suggestion « petit ajout »
// sous les paliers (lib/paliers/suggestion), mêmes règles, sans canette (dans
// le doute, boisson exclue), ni coffret, sans aucun cadeau d'une période en cours ou à venir. `cadeaux` :
// ces variantes cadeaux (métachamp public), null si illisible : le tiroir ne
// suggère alors rien.
//
// `barre` (25/12/2026) : un parfum de Crunch Bar en stock, pour « Ajoute une barre :
// point relais offert » (lib/livraison-panier). Jamais un parfum qui sert de cadeau :
// acheté, il pourrait prendre la remise du cadeau.

const BARRE = 'crunch-bar-barre-proteinee'

/** Prix maximal d'un « petit » article (écart max 15 € pour un cadeau). */
const PRIX_MAX_PETIT = 30

const monoVarianteEnStock = (p: ShopifyProduct) => {
  const vs = p.variants?.nodes ?? []
  return vs.length === 1 && vs[0]?.availableForSale === true
}

const proposable = (p: ShopifyProduct) =>
  monoVarianteEnStock(p) && isAutoPromotable(p) && p.vendor?.toLowerCase() !== MARQUE_HORS_ACCUEIL.toLowerCase()

const versArticle = (p: ShopifyProduct) => ({
  handle: p.handle,
  title: p.title,
  image: p.featuredImage?.url ?? null,
  price: p.priceRange.minVariantPrice.amount,
  currency: p.priceRange.minVariantPrice.currencyCode,
  variantId: p.variants.nodes[0].id, // toujours défini (mono-variante filtrée avant)
  family: familyOf(p),
  productId: idNumerique(p.id),
})

export async function GET() {
  try {
    const [{ nodes }, bas, paliers, crunch] = await Promise.all([
      getProducts({ first: 100, sortKey: 'BEST_SELLING' }),
      getProducts({ first: 80, sortKey: 'PRICE', query: 'available_for_sale:true' }).catch(() => null),
      lirePaliers().catch(() => null),
      getProductByHandle(BARRE).catch(() => null),
    ])

    const items = nodes
      .filter((p) => p.productType !== 'Pack' && proposable(p)) // pack = alternative, pas un complément
      .map(versArticle)
      .slice(0, 12)

    const creatine = creatineAProposer(nodes.filter((p) => familyOf(p) === 'creatine' && proposable(p)))

    const cadeaux = paliers ? variantesCadeaux(paliers.periodes, new Date()) : null
    const petits =
      cadeaux && bas
        ? bas.nodes
            .filter((p) => {
              if (!proposable(p)) return false
              const famille = familyOf(p)
              if (famille === 'pack' || estCanette({ title: p.title, family: famille })) return false
              // Coffret = produit composé, comme un pack (ses composants peuvent porter un cadeau).
              if (/coffret/i.test(p.productType ?? '') || (p.tags ?? []).includes('coffret-noel')) return false
              if (cadeaux.has(p.variants.nodes[0].id)) return false
              const prix = Number(p.priceRange.minVariantPrice.amount)
              return prix > 0 && prix <= PRIX_MAX_PETIT
            })
            .map(versArticle)
            .slice(0, 30)
        : []

    const parfum = cadeaux && crunch?.variants.nodes.find((v) => v.availableForSale && !cadeaux.has(v.id))
    const barre: Barre | null =
      crunch && parfum
        ? {
            variantId: parfum.id,
            nom: 'Crunch Bar',
            parfum: parfum.title,
            image: parfum.image?.url ?? crunch.featuredImage?.url ?? null,
            price: parfum.price.amount,
            currency: parfum.price.currencyCode,
          }
        : null

    return NextResponse.json(
      { items, creatine: creatine ? versArticle(creatine) : null, petits, cadeaux: cadeaux ? [...cadeaux] : null, barre },
      // Cache au CDN (s-maxage) mais PAS dans le navigateur (max-age=0) : le
      // client récupère toujours une liste fraîche (best-sellers / stock à jour)
      // sans re-taper Shopify à chaque fois — le CDN sert sa copie 5 min.
      { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=600' } }
    )
  } catch {
    // Shopify indisponible / pas de clés → section masquée côté front.
    return NextResponse.json({ items: [], creatine: null, petits: [], cadeaux: null, barre: null })
  }
}
