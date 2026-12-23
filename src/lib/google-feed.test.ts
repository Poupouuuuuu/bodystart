import { describe, it, expect } from 'vitest'
import {
  buildGoogleFeedXml,
  googleCategoryFor,
  isValidGtin,
  htmlToText,
  formatGooglePrice,
  escapeXml,
  cdata,
  type FeedProduct,
} from './google-feed'

describe('googleCategoryFor — mapping productType → taxonomie officielle Google', () => {
  it('compléments (défaut) → 525 Vitamins & Supplements', () => {
    for (const t of ['Protéines', 'Créatine', 'Santé', 'Glucides', 'Pack', null]) {
      expect(googleCategoryFor(t)).toBe('525')
    }
  })
  it('Barres protéinées et Snacks → 2984 Nutrition Bars, Boissons → 5723 Sports & Energy Drinks', () => {
    expect(googleCategoryFor('Barres protéinées')).toBe('2984')
    expect(googleCategoryFor('Snacks')).toBe('2984')
    expect(googleCategoryFor('Boissons')).toBe('5723')
  })
  it('Accessoires → aucune catégorie (auto-classification Google)', () => {
    expect(googleCategoryFor('Accessoires')).toBeNull()
    const { xml } = buildGoogleFeedXml([makeProduct({ productType: 'Accessoires' })], SITE)
    expect(xml).not.toContain('google_product_category')
    expect(xml).toContain('<g:product_type><![CDATA[Accessoires]]></g:product_type>')
  })
})

function makeProduct(overrides: Partial<FeedProduct> = {}): FeedProduct {
  return {
    id: 'gid://shopify/Product/111',
    title: 'Whey Test',
    handle: 'whey-test',
    descriptionHtml: '<p>Une <strong>whey</strong> &amp; co.</p>',
    vendor: 'Eric Favre',
    productType: 'Protéines',
    tags: [],
    publieSurLeSite: true,
    featuredImage: { url: 'https://cdn.shopify.com/img-main.jpg' },
    images: { nodes: [{ url: 'https://cdn.shopify.com/img-main.jpg' }, { url: 'https://cdn.shopify.com/img-2.jpg' }] },
    variants: {
      nodes: [
        {
          id: 'gid://shopify/ProductVariant/222',
          title: 'Default Title',
          sku: null,
          barcode: '7340224405384',
          price: '29.9',
          compareAtPrice: null,
          availableForSale: true,
          image: null,
        },
      ],
    },
    ...overrides,
  }
}

const SITE = 'https://bodystart-nutrition.fr'

describe('isValidGtin', () => {
  it('accepte un EAN-13 réel du catalogue', () => {
    expect(isValidGtin('7340224405384')).toBe(true)
    expect(isValidGtin('5904347171100')).toBe(true)
  })
  it('rejette une clé GS1 fausse', () => {
    expect(isValidGtin('7340224405385')).toBe(false)
  })
  it('rejette vides, codes internes, longueurs invalides', () => {
    expect(isValidGtin(null)).toBe(false)
    expect(isValidGtin('')).toBe(false)
    expect(isValidGtin('ABC-123')).toBe(false)
    expect(isValidGtin('12345')).toBe(false)
  })
})

describe('helpers', () => {
  it('htmlToText strip + décode', () => {
    expect(htmlToText('<p>A &amp; B<br>C</p>')).toBe('A & B\nC')
  })
  it('formatGooglePrice : 2 décimales + EUR ; rejette 0/NaN', () => {
    expect(formatGooglePrice('29.9')).toBe('29.90 EUR')
    expect(formatGooglePrice('0')).toBeNull()
    expect(formatGooglePrice('abc')).toBeNull()
  })
  it('escapeXml et cdata (séquence ]]> neutralisée)', () => {
    expect(escapeXml('a&b<c>')).toBe('a&amp;b&lt;c&gt;')
    expect(cdata('x]]>y')).toBe('<![CDATA[x]]]]><![CDATA[>y]]>')
  })
})

describe('buildGoogleFeedXml', () => {
  it('item complet : id numérique, gtin, lien canonique, catégorie, in_stock', () => {
    const { xml, counters } = buildGoogleFeedXml([makeProduct()], SITE)
    expect(counters.items).toBe(1)
    expect(xml).toContain('<g:id>222</g:id>')
    expect(xml).toContain('<g:item_group_id>111</g:item_group_id>')
    expect(xml).toContain('<link>https://bodystart-nutrition.fr/products/whey-test?variant=222</link>')
    expect(xml).toContain('<g:price>29.90 EUR</g:price>')
    expect(xml).toContain('<g:gtin>7340224405384</g:gtin>')
    expect(xml).toContain('<g:availability>in_stock</g:availability>')
    // 525 = Vitamins & Supplements (l'ancien 2984 était en réalité « Nutrition
    // Bars » dans la taxonomie officielle — bug corrigé le 2026-08-05).
    expect(xml).toContain('<g:google_product_category>525</g:google_product_category>')
    expect(xml).toContain('<g:brand><![CDATA[Eric Favre]]></g:brand>')
    expect(xml).not.toContain('identifier_exists') // gtin présent
    expect(xml).toContain('<g:additional_image_link>https://cdn.shopify.com/img-2.jpg</g:additional_image_link>')
    // titre mono-variante : pas de suffixe "Default Title"
    expect(xml).toContain('<title><![CDATA[Eric Favre Whey Test]]></title>')
  })

  it('promo : g:price = compareAt, g:sale_price = prix réel', () => {
    const p = makeProduct()
    p.variants.nodes[0].compareAtPrice = '39.9'
    const { xml } = buildGoogleFeedXml([p], SITE)
    expect(xml).toContain('<g:price>39.90 EUR</g:price>')
    expect(xml).toContain('<g:sale_price>29.90 EUR</g:sale_price>')
  })

  it('lot à composants (pack, coffret) : g:is_bundle yes, sinon absent', () => {
    const pack = makeProduct({ productType: 'Pack' })
    pack.variants.nodes[0].requiresComponents = true
    expect(buildGoogleFeedXml([pack], SITE).xml).toContain('<g:is_bundle>yes</g:is_bundle>')
    expect(buildGoogleFeedXml([makeProduct()], SITE).xml).not.toContain('is_bundle')
  })

  it('identifier_exists=no si ni gtin ni sku', () => {
    const p = makeProduct()
    p.variants.nodes[0].barcode = 'CODE-INTERNE'
    const { xml } = buildGoogleFeedXml([p], SITE)
    expect(xml).not.toContain('<g:gtin>')
    expect(xml).toContain('<g:identifier_exists>no</g:identifier_exists>')
  })

  it('exclusions produit : tag exclu-google, absent du site (retiré, ou vendu au comptoir seulement)', () => {
    const tagged = makeProduct({ tags: ['exclu-google'] })
    // Retiré de BodyStart Site mais encore sur Online Store (French Pump, 03/11/2026) :
    // son URL redirige, il ne doit plus partir chez Google.
    const horsSite = makeProduct({ publieSurLeSite: false })
    horsSite.variants.nodes[0].sellableOnlineQuantity = 4 // en rayon, au comptoir
    const { counters, xml, stock } = buildGoogleFeedXml([tagged, horsSite], SITE)
    expect(counters.items).toBe(0)
    expect(counters.skippedProducts).toBe(2)
    expect(xml + stock).not.toContain('<item>')
  })

  it('skip variante sans image / sans prix', () => {
    const noImage = makeProduct({ featuredImage: null, images: { nodes: [] } })
    const noPrice = makeProduct()
    noPrice.variants.nodes[0].price = '0'
    const { counters } = buildGoogleFeedXml([noImage, noPrice], SITE)
    expect(counters.items).toBe(0)
    expect(counters.skippedNoImage).toBe(1)
    expect(counters.skippedNoPrice).toBe(1)
  })

  it('multi-variantes : un item par variante, titre et lien propres, out_of_stock si non achetable en ligne', () => {
    const p = makeProduct()
    p.variants.nodes = [
      { ...p.variants.nodes[0], id: 'gid://shopify/ProductVariant/1', title: 'Vanille / 810g', selectedOptions: [{ name: 'Saveur', value: 'Vanille' }, { name: 'Poids', value: '810g' }] },
      {
        ...p.variants.nodes[0],
        id: 'gid://shopify/ProductVariant/2',
        title: 'Choco / 2kg',
        selectedOptions: [{ name: 'Saveur', value: 'Choco' }, { name: 'Poids', value: '2kg' }],
        barcode: null,
        availableForSale: false,
        price: '49.9',
      },
    ]
    const { xml, counters } = buildGoogleFeedXml([p], SITE)
    expect(counters.items).toBe(2)
    expect(xml).toContain('<title><![CDATA[Eric Favre Whey Test 810 g Vanille]]></title>')
    expect(xml).toContain('<title><![CDATA[Eric Favre Whey Test 2 kg Choco]]></title>')
    expect(xml).toContain('/products/whey-test?variant=1</link>')
    expect(xml).toContain('/products/whey-test?variant=2</link>')
    expect(xml).toContain('<g:availability>out_of_stock</g:availability>')
  })

  it('variante masquée (masquer_site et non achetable) : hors du flux, les autres items inchangés', () => {
    const p = makeProduct()
    const base = p.variants.nodes[0]
    p.variants.nodes = [
      { ...base, id: 'gid://shopify/ProductVariant/1', title: 'Chocolat / 1 kg' },
      // 500 g arrêté, épuisé, masqué : sort du flux
      { ...base, id: 'gid://shopify/ProductVariant/2', title: 'Fraise / 500 g', availableForSale: false, masque: { value: 'true' } },
      // 500 g arrêté mais encore en stock : reste
      { ...base, id: 'gid://shopify/ProductVariant/3', title: 'Matcha Latte / 500 g', availableForSale: true, masque: { value: 'true' } },
    ]
    const { xml, counters } = buildGoogleFeedXml([p], SITE)
    expect(counters.items).toBe(2)
    expect(counters.skippedHidden).toBe(1)
    expect(xml).not.toContain('<g:id>2</g:id>')
    expect(xml).toContain('<g:id>3</g:id>')
    expect(xml).toContain('<g:item_group_id>111</g:item_group_id>')
  })

  it('disponibilité = API Storefront : non achetable en ligne → out_of_stock, même avec du stock au dépôt', () => {
    // Protein Water ON Tropical le 13/10/2026 : 0 à Coignières, 11 au dépôt GymCoach.
    const p = makeProduct()
    p.variants.nodes[0].availableForSale = false
    const { xml } = buildGoogleFeedXml([p], SITE)
    expect(xml).toContain('<g:availability>out_of_stock</g:availability>')
    expect(xml).not.toContain('in_stock')
  })

  it('photos : celle de la variante, puis les photos communes, jamais celle d’un autre parfum', () => {
    const img = (n: string) => ({ url: `https://cdn.shopify.com/${n}.jpg` })
    const p = makeProduct({ featuredImage: img('orange'), images: { nodes: [img('orange'), img('cola'), img('valeurs')] } })
    const base = p.variants.nodes[0]
    p.variants.nodes = [{ ...base, id: 'gid://x/1', image: img('orange') }, { ...base, id: 'gid://x/2', image: img('cola') }]
    const [orange, cola] = buildGoogleFeedXml([p], SITE).xml.split('<item>').slice(1)
    expect(orange).toContain('<g:image_link>https://cdn.shopify.com/orange.jpg')
    expect(orange).not.toContain('cola.jpg')
    expect(cola).not.toContain('orange.jpg')
    for (const x of [orange, cola]) expect(x).toContain('<g:additional_image_link>https://cdn.shopify.com/valeurs.jpg')
  })

  it('stock de la boutique : mêmes identifiants, en stock à Coignières seulement, sans prix ni délai de retrait', () => {
    const p = makeProduct()
    const base = p.variants.nodes[0]
    p.variants.nodes = [
      { ...base, id: 'gid://x/1', sku: 'SKU-1', sellableOnlineQuantity: 3 },
      { ...base, id: 'gid://x/2', sellableOnlineQuantity: 0, availableForSale: false },
      { ...base, id: 'gid://x/3', sellableOnlineQuantity: 0 }, // vendable à découvert : rien en rayon
      { ...base, id: 'gid://x/4', sellableOnlineQuantity: 1, image: null },
    ]
    const { xml, stock } = buildGoogleFeedXml([p], SITE)
    const ids = (x: string) => [...x.matchAll(/<g:id>(.*?)<\/g:id>/g)].map((m) => m[1])
    expect(ids(stock)).toEqual(['SKU-1', '4'])
    expect(ids(xml)).toEqual(expect.arrayContaining(ids(stock)))
    expect(stock).toContain('<g:store_code>COIGNIERES</g:store_code><g:availability>in_stock</g:availability>')
    expect(stock).not.toMatch(/g:price|pickup|out_of_stock/)
  })

  it('réserve, marque hors Google et coffret hors période : dans aucun des deux flux, même publiés sur le site', () => {
    const flux = (p: Partial<FeedProduct>, date = '2026-12-23T12:00:00+01:00') => {
      const x = makeProduct(p)
      x.variants.nodes[0].sellableOnlineQuantity = 4
      const { xml, stock } = buildGoogleFeedXml([x], SITE, new Date(date))
      return [xml, stock].map((f) => f.split('<item>').length - 1)
    }
    expect(flux({})).toEqual([1, 1])
    expect(flux({ reserve: { value: '1' } })).toEqual([0, 0])
    expect(flux({ reserve: { value: '0' } })).toEqual([1, 1])
    expect(flux({ vendor: 'OstroVit' })).toEqual([0, 0])
    expect(flux({ tags: ['coffret-noel'] })).toEqual([1, 1])
    expect(flux({ tags: ['coffret-noel'] }, '2026-12-24T16:01:00+01:00')).toEqual([0, 0])
  })
})
