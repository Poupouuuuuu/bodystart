// @vitest-environment jsdom
/**
 * Variante d'ouverture de la fiche produit (29/09/2026) :
 * - sans paramètre : la première saveur EN STOCK (YEAAH EAA s'ouvrait sur
 *   Fruit Punch épuisé alors que Tropical et Watermelon étaient disponibles) ;
 * - avec ?variant=<ID> (pubs dynamiques Meta) : cette variante, même épuisée ;
 * - un seul ViewContent Meta, avec la variante réellement affichée.
 */
import { createElement } from 'react'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { BODY_START_STORES, type ShopifyProductVariant } from '@/lib/shopify/types'

const viewContent = vi.fn()
vi.mock('@/lib/meta-pixel', () => ({
  metaViewContent: (item: unknown) => {
    viewContent(item)
    return 'event-id'
  },
}))
vi.mock('@/lib/analytics', () => ({ gaViewItem: vi.fn() }))
vi.mock('@/hooks/useCart', () => ({ useCart: () => ({ addItem: vi.fn(async () => true), isOpen: false }) }))
vi.mock('next/image', () => ({
  default: (props: { src: string; alt: string }) => createElement('img', { src: props.src, alt: props.alt }),
}))
vi.mock('next/link', () => ({
  default: (props: { href: string; children: React.ReactNode }) => createElement('a', { href: props.href }, props.children),
}))

import BuyBoxV2 from './BuyBoxV2'

// Données réelles de YEAAH EAA au 29/09/2026.
const img = (name: string) => ({ url: `https://cdn.shopify.com/${name}.png`, altText: name, width: 800, height: 800 })
const variant = (id: string, flavor: string, available: boolean): ShopifyProductVariant => ({
  id: `gid://shopify/ProductVariant/${id}`,
  title: `${flavor} / 400g`,
  availableForSale: available,
  quantityAvailable: available ? 10 : 0,
  price: { amount: '29.9', currencyCode: 'EUR' },
  compareAtPrice: null,
  image: img(flavor),
  selectedOptions: [
    { name: 'Saveur', value: flavor },
    { name: 'Format', value: '400g' },
  ],
})
const VARIANTS = [
  variant('53981934813526', 'Fruit Punch', false),
  variant('53981934846294', 'Tropical', true),
  variant('53981934879062', 'Watermelon', true),
]

function renderFiche(search: string, props: object = {}) {
  window.history.replaceState({}, '', `/products/yeaah-eaa${search}`)
  return render(
    createElement(BuyBoxV2, {
      images: VARIANTS.map((v) => v.image!),
      variants: VARIANTS,
      title: 'YEAAH EAA',
      handle: 'yeaah-eaa',
      productType: 'Acides aminés',
      vendor: 'Dedicated',
      ...props,
    })
  )
}

const pressedFlavor = () =>
  screen
    .getAllByRole('button', { pressed: true })
    .map((b) => b.textContent ?? '')
    .find((t) => /Fruit Punch|Tropical|Watermelon/.test(t))

beforeEach(() => {
  viewContent.mockClear()
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("BuyBoxV2 : variante d'ouverture", () => {
  it('sans paramètre : première saveur en stock (Tropical), pas Fruit Punch épuisé', async () => {
    renderFiche('')
    await waitFor(() => expect(viewContent).toHaveBeenCalledTimes(1))
    expect(pressedFlavor()).toMatch(/Tropical/)
    expect(viewContent.mock.calls[0][0]).toMatchObject({ variantId: 'gid://shopify/ProductVariant/53981934846294' })
  })

  it('?variant= de la pub (Watermelon) : la fiche s’ouvre sur Watermelon, un seul ViewContent', async () => {
    renderFiche('?utm_source=instagram&variant=53981934879062&fbclid=abc123')
    await waitFor(() => expect(pressedFlavor()).toMatch(/Watermelon/))
    await waitFor(() => expect(viewContent).toHaveBeenCalledTimes(1))
    expect(viewContent.mock.calls[0][0]).toMatchObject({ variantId: 'gid://shopify/ProductVariant/53981934879062' })
  })

  it('?variant= d’une saveur épuisée : respectée, avec le bandeau épuisé', async () => {
    renderFiche('?variant=53981934813526')
    await waitFor(() => expect(pressedFlavor()).toMatch(/Fruit Punch/))
    expect(screen.getByText(/momentanément épuisé/i)).toBeTruthy()
    await waitFor(() => expect(viewContent).toHaveBeenCalledTimes(1))
    expect(viewContent.mock.calls[0][0]).toMatchObject({ variantId: 'gid://shopify/ProductVariant/53981934813526' })
  })

  it('un parfum épuisé dans la liste : une ligne dit qu’on peut le choisir, remplacée par le formulaire une fois choisi', async () => {
    renderFiche('')
    expect(screen.getByText(/Choisis-le, on te prévient/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Fruit Punch, épuisé' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Me prévenir' })).toBeTruthy())
    expect(screen.queryByText(/Choisis-le, on te prévient/)).toBeNull()
  })

  it('produit arrêté, tout à zéro : « ne sera pas réapprovisionné », sans « Me prévenir » ni promesse', () => {
    renderFiche('', { arrete: true, variants: VARIANTS.map((v) => ({ ...v, availableForSale: false, quantityAvailable: 0 })) })
    expect(screen.getByText('Ce produit ne sera pas réapprovisionné.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Me prévenir' })).toBeNull()
    expect(screen.queryByText(/momentanément|on te prévient/i)).toBeNull()
  })

  it('produit arrêté avec du stock dans un autre parfum : rien ne change', async () => {
    renderFiche('?variant=53981934813526', { arrete: true })
    await waitFor(() => expect(screen.getByText('Momentanément épuisé dans ce parfum.')).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Me prévenir' })).toBeTruthy()
  })

  it('?variant= inconnu : retour à la première saveur en stock', async () => {
    renderFiche('?variant=123456')
    await waitFor(() => expect(viewContent).toHaveBeenCalledTimes(1))
    expect(pressedFlavor()).toMatch(/Tropical/)
  })
})

describe('formats affichés à la française (Mutant Mass)', () => {
  it('« 2.27kg » et « 6.8kg » s’affichent « 2,27 kg » et « 6,8 kg », titres Shopify intacts', () => {
    window.history.replaceState({}, '', '/products/mutant-mass')
    const mm = (id: string, size: string): ShopifyProductVariant => ({
      ...variant(id, 'Triple Chocolate', true),
      title: `Triple Chocolate / ${size}`,
      selectedOptions: [
        { name: 'Saveur', value: 'Triple Chocolate' },
        { name: 'Format', value: size },
      ],
    })
    const variants = [mm('1', '2.27kg'), mm('2', '6.8kg')]
    render(
      createElement(BuyBoxV2, {
        images: [img('mutant')],
        variants,
        title: 'Mutant Mass',
        handle: 'mutant-mass',
        productType: 'Protéines',
        vendor: 'Mutant',
      })
    )
    expect(screen.getByRole('button', { name: /^2,27\s+kg/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^6,8\s+kg/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /2\.27kg/ })).toBeNull()
    expect(variants[0].title).toBe('Triple Chocolate / 2.27kg')
  })
})

describe('choix du parfum et du format (refonte 2027)', () => {
  const v = (id: string, parfum: string, format: string, prix: string, dispo: boolean, photo: string | null = `${parfum}-${format}`): ShopifyProductVariant => ({
    ...variant(id, parfum, dispo),
    title: `${parfum} / ${format}`,
    price: { amount: prix, currencyCode: 'EUR' },
    image: photo ? img(photo) : null,
    selectedOptions: [
      { name: 'Saveur', value: parfum },
      { name: 'Format', value: format },
    ],
  })
  const whey = [
    v('1', 'Chocolat', '500 g', '23.9', false),
    v('2', 'Chocolat', '1 kg', '44.9', true),
    v('3', 'Chocolat', '2,25 kg', '89.9', true),
    v('4', 'Matcha', '500 g', '23.9', true),
    v('5', 'Matcha', '1 kg', '44.9', false),
    v('6', 'Matcha', '2,25 kg', '89.9', false),
    v('7', 'Pistache', '1 kg', '44.9', false),
  ]
  const rendre = (search = '') => {
    window.history.replaceState({}, '', `/products/whey${search}`)
    return render(
      createElement(BuyBoxV2, {
        images: whey.map((x) => x.image!),
        variants: whey,
        title: 'Whey',
        handle: 'whey',
        productType: 'Protéines',
        vendor: 'Nutrimuscle',
        mesures: { [whey[1].id]: { kilo: '44,90 € le kilo', dose: null }, [whey[2].id]: { kilo: '39,96 € le kilo', dose: '75 portions de 30 g' } },
      })
    )
  }

  it('ouvre sur le plus petit format en stock ; le grand est à côté, avec son prix au kilo', () => {
    const { container } = rendre()
    expect(screen.getByRole('button', { name: /^1\s+kg/ }).getAttribute('aria-pressed')).toBe('true')
    expect(container.textContent).not.toContain('75 portions de 30 g')
    const grand = screen.getByRole('button', { name: /^2,25\s+kg/ })
    expect(grand.textContent).toContain('39,96 € le kilo')
    fireEvent.click(grand)
    expect(container.textContent).toContain('75 portions de 30 g')
  })

  it('format épuisé dans ce parfum : « Dispo en Matcha », et le clic y mène', async () => {
    rendre()
    const bouton = screen.getByRole('button', { name: /^500\s+g, disponible en Matcha/ })
    fireEvent.click(bouton)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Matcha' }).getAttribute('aria-pressed')).toBe('true'))
  })

  it('parfum épuisé partout : annoncé, et cliquable pour l’alerte de retour en stock', () => {
    const { container } = rendre()
    fireEvent.click(screen.getByRole('button', { name: 'Pistache, épuisé' }))
    expect(container.textContent).toMatch(/momentanément épuisé/i)
  })
})

describe('barre d’achat fixe : la variante choisie à côté du prix', () => {
  it('rappelle la saveur choisie et suit le changement de saveur', async () => {
    renderFiche('')
    await waitFor(() => expect(viewContent).toHaveBeenCalledTimes(1))
    // Format 400 g identique partout : seule la saveur est rappelée.
    expect(screen.getByTitle('Tropical')).toBeTruthy()
    screen.getByRole('button', { name: 'Watermelon' }).click()
    await waitFor(() => expect(screen.getByTitle('Watermelon')).toBeTruthy())
    expect(screen.queryByTitle('Tropical')).toBeNull()
  })
})

describe('barre d’achat fixe : visibilité du bouton principal', () => {
  type Rappel = (entries: { intersectionRatio: number }[]) => void
  const observateurs: { rappel: Rappel; marge: string }[] = []
  beforeEach(() => {
    observateurs.length = 0
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(rappel: Rappel, options: { rootMargin: string }) {
          observateurs.push({ rappel, marge: options.rootMargin })
        }
        observe() {}
        disconnect() {}
      },
    )
  })
  afterEach(() => document.documentElement.style.removeProperty('--bandeau-cookies'))

  const barre = () => screen.getByTitle('Tropical').closest('div.fixed') as HTMLElement

  it('cachée quand le bouton est visible à 90 %, affichée s’il ne dépasse qu’à moitié', async () => {
    renderFiche('')
    await waitFor(() => expect(observateurs.length).toBe(1))
    const { rappel } = observateurs[0]
    rappel([{ intersectionRatio: 1 }])
    await waitFor(() => expect(barre().hasAttribute('inert')).toBe(true))
    rappel([{ intersectionRatio: 0.5 }])
    await waitFor(() => expect(barre().hasAttribute('inert')).toBe(false))
  })

  it('la partie cachée par le bandeau cookies ne compte pas (marge refaite quand il change)', async () => {
    document.documentElement.style.setProperty('--bandeau-cookies', '117px')
    renderFiche('')
    await waitFor(() => expect(observateurs.length).toBe(1))
    expect(observateurs[0].marge).toBe('0px 0px -125px 0px')
    document.documentElement.style.setProperty('--bandeau-cookies', '0px')
    await waitFor(() => expect(observateurs.length).toBe(2))
    expect(observateurs[1].marge).toBe('0px 0px -8px 0px')
  })
})

describe('carte cadeau', () => {
  const carte = (id: string, montant: string): ShopifyProductVariant => ({
    ...variant(id, montant, true),
    title: montant,
    quantityAvailable: 0,
    price: { amount: montant.replace(/[^\d]/g, ''), currencyCode: 'EUR' },
    selectedOptions: [{ name: 'Valeurs', value: montant }],
  })
  const rendre = (carteCadeau: boolean) => {
    window.history.replaceState({}, '', '/products/carte-cadeau')
    return render(
      createElement(BuyBoxV2, {
        images: [img('carte')],
        variants: [carte('25', '25 €'), carte('50', '50 €'), carte('100', '100 €')],
        title: 'Carte cadeau',
        handle: 'carte-cadeau',
        productType: '',
        vendor: 'BodyStart Nutrition',
        productId: 'gid://shopify/Product/1',
        // Avec la boutique, comme la vraie fiche : c'est elle qui déclenche la lecture du stock.
        activeStore: BODY_START_STORES.find((b) => b.isActive),
        carteCadeau,
      })
    ).container.textContent ?? ''
  }

  it('choix du montant, sans quantité, livraison, retrait, retour ni stock', () => {
    const texte = rendre(true)
    expect(texte).toContain('Montant')
    expect(texte).not.toContain('Parfum')
    expect(screen.queryByRole('button', { name: 'Augmenter la quantité' })).toBeNull()
    expect(texte).toContain('Code envoyé par e-mail dès le paiement validé')
    expect(texte).toContain('une carte par commande')
    expect(texte).toContain('Valable 12\u00a0mois après l\u2019achat')
    expect(texte).not.toMatch(/retour|retrait|livraison offerte|point relais|en stock/i)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('les autres fiches gardent quantité, livraison et stock', () => {
    const texte = rendre(false)
    expect(texte).toContain('Format')
    expect(screen.getByRole('button', { name: 'Augmenter la quantité' })).toBeTruthy()
    expect(texte).not.toContain('Code envoyé par e-mail dès le paiement validé')
    expect(fetch).toHaveBeenCalled()
  })
})

describe('rendu du serveur (route /products/[handle]/v/[variante])', () => {
  const html = async (varianteDuLien?: string) => {
    const { renderToString } = await import('react-dom/server')
    const variants = VARIANTS.map((v, i) => ({ ...v, price: { ...v.price, amount: ['19.9', '29.9', '39.9'][i] } }))
    return renderToString(createElement(BuyBoxV2, { images: VARIANTS.map((v) => v.image!), variants, title: 'YEAAH EAA', handle: 'yeaah-eaa', varianteDuLien })).replace(/[\u00a0\u202f]/g, ' ')
  }
  it('prix de la variante du lien dès le HTML, même épuisée ; lien inconnu : fiche habituelle', async () => {
    expect(await html('53981934879062')).toContain('39,90 €')
    expect(await html('53981934879062')).not.toContain('29,90 €')
    expect(await html('53981934813526')).toContain('19,90 €')
    expect(await html('99999999999999')).toBe(await html())
  })
})
