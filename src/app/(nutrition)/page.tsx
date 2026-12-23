import type { Metadata } from 'next'
import Heros from '@/components/home/accueil2027/Heros'
import Ventes from '@/components/home/accueil2027/Ventes'
import Rayons from '@/components/home/accueil2027/Rayons'
import Conseil from '@/components/home/accueil2027/Conseil'
import CarteCadeau, { type MontantCarte } from '@/components/home/accueil2027/CarteCadeau'
import Boutique from '@/components/home/accueil2027/Boutique'
import Guides from '@/components/home/accueil2027/Guides'
import RangeePacks from '@/components/home/RangeePacks'
import CoffretsNoelV3 from '@/components/home/v3/CoffretsNoelV3'
import VuSurInstagramV3 from '@/components/home/v3/VuSurInstagramV3'
import { getCoffrets, getCollectionByHandle, getProductByHandle } from '@/lib/shopify'
import { carteCadeauPubliee } from '@/lib/shopify/carte-publiee'
import { lireNoteGoogle } from '@/lib/shopify/google-rating'
import { catalogueDuSite } from '@/lib/shopify/recherche'
import { getPlusVendus } from '@/lib/shopify/vedettes'
import { PAR_ONGLET } from '@/lib/accueil-rayons'
import { coffretsVisibles, dateCoffrets, estCoffret } from '@/lib/coffrets'
import { LIEN_CARTE_CADEAU } from '@/lib/menu'
import { offresDesCartes } from '@/lib/offres-cartes'
import { pastillesDesProduits } from '@/lib/pastilles-accueil'
import { buildPageMetadata } from '@/lib/seo'

// Refonte 2027, maquette validée par l'utilisateur le 22/12/2026 : grande
// photo, produits les plus vendus avec leurs onglets, rayons en photo, conseil,
// carte cadeau, boutique. Le même toute l'année : une saison ne change que le
// texte du bandeau noir (décision de l'utilisateur, 22/12/2026).

export const metadata: Metadata = {
  ...buildPageMetadata({
    path: '/',
    title: 'Compléments alimentaires Coignières (ex-BodyFit) | BodyStart',
    description:
      'BodyStart Nutrition, anciennement BodyFit Coignières : compléments sport et santé (78). Conseil gratuit en boutique, Click & Collect gratuit.',
  }),
  // <title> exact (60 caractères, audit SEO du 10/10/2026 : l'ancien en
  // faisait 79, coupé dans Google), bypass du template. « ex-BodyFit » gardé
  // (demande d'Adam du 25/09/2026 ; « bodyfit coignières » : 62 impressions,
  // 7 clics en 90 jours, position 3,6), choisi avec Claude Gestion.
  title: {
    absolute: 'Compléments alimentaires Coignières (ex-BodyFit) | BodyStart',
  },
}

// ISR : la home (best-sellers Shopify + leurs images) se régénère chaque heure.
// Sans ça, le rendu statique fige les produits/images au moment du build →
// placeholder "BS" sur les produits ajoutés/imagés après le dernier déploiement.
export const revalidate = 3600

// Coffrets de Noël : du 2/11 au 24/12 16 h, heure de Paris (lib/coffrets), puis
// les packs à leur place (24/12/2026) : collection Shopify « packs », dans son
// ordre, en stock seulement. Hors production, ?coffrets_date=2026-12-25 force la
// date (la page devient alors dynamique) ; en production searchParams n'est
// jamais lu, la home reste en ISR.
async function packsDuMoment(searchParams: Promise<Record<string, string | string[] | undefined>>) {
  const env = process.env.VERCEL_ENV
  const forcee = env === 'production' ? undefined : (await searchParams).coffrets_date
  if (coffretsVisibles(dateCoffrets(forcee, env))) return { coffrets: await getCoffrets().catch(() => []), packs: [] }
  const collection = await getCollectionByHandle('packs', 24).catch(() => null)
  return { coffrets: [], packs: (collection?.products?.nodes ?? []).filter((p) => p.availableForSale !== false && !estCoffret(p)) }
}

// Mêmes textes que la page /packs.
const TEXTES_PACKS = {
  surTitre: 'Bons plans',
  titre: 'Nos packs',
  texte: "Nos meilleurs produits regroupés pour t'aider à économiser. Une routine complète, un seul prix.",
  lien: '/packs',
  libelleLien: 'Voir les packs',
}

/** Montants en vente de la carte cadeau ; vide tant qu'elle n'est pas publiée sur le site. */
async function montantsCarteCadeau(): Promise<MontantCarte[]> {
  if (!(await carteCadeauPubliee())) return []
  const carte = await getProductByHandle(LIEN_CARTE_CADEAU.href.replace('/products/', '')).catch(() => null)
  return (carte?.variants.nodes ?? [])
    .filter((v) => v.availableForSale)
    .map((v) => ({ id: v.id, euros: Number(v.price.amount) }))
    .sort((a, b) => a.euros - b.euros)
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  // Produits rendus avec la page, SANS <Suspense> (en ISR, le streaming les
  // enverrait dans un bloc caché, invisible sans JS).
  const [{ coffrets, packs }, produits, offres, montants, catalogue, note] = await Promise.all([
    packsDuMoment(searchParams),
    getPlusVendus(PAR_ONGLET),
    offresDesCartes(),
    montantsCarteCadeau(),
    catalogueDuSite().catch(() => []),
    lireNoteGoogle(),
  ])
  return (
    <>
      <Heros catalogue={catalogue} note={note} />
      {produits.length > 0 && <Ventes produits={produits} pastilles={pastillesDesProduits(offres, produits)} />}
      <CoffretsNoelV3 coffrets={coffrets} />
      <RangeePacks produits={packs} textes={TEXTES_PACKS} />
      <Rayons />
      <Conseil />
      {montants.length > 0 && <CarteCadeau montants={montants} />}
      {/* Masqué tant que src/lib/social-proof.ts est vide. */}
      <VuSurInstagramV3 />
      <Boutique />
      <Guides />
    </>
  )
}
