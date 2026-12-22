import type { Metadata } from 'next'
import AccueilSaison from '@/components/home/AccueilSaison'
import Heros from '@/components/home/accueil2027/Heros'
import Ventes from '@/components/home/accueil2027/Ventes'
import Rayons from '@/components/home/accueil2027/Rayons'
import Conseil from '@/components/home/accueil2027/Conseil'
import CarteCadeau, { type MontantCarte } from '@/components/home/accueil2027/CarteCadeau'
import Boutique from '@/components/home/accueil2027/Boutique'
import Guides from '@/components/home/accueil2027/Guides'
import CoffretsNoelV3 from '@/components/home/v3/CoffretsNoelV3'
import VuSurInstagramV3 from '@/components/home/v3/VuSurInstagramV3'
import { decorSaison } from '@/components/saison/decors'
import { getCoffrets, getProductByHandle } from '@/lib/shopify'
import { carteCadeauPubliee } from '@/lib/shopify/carte-publiee'
import { apercuSaison, getSaison } from '@/lib/shopify/saison'
import { getPlusVendus } from '@/lib/shopify/vedettes'
import { PAR_ONGLET } from '@/lib/accueil-rayons'
import { coffretsVisibles, dateCoffrets } from '@/lib/coffrets'
import { LIEN_CARTE_CADEAU } from '@/lib/menu'
import { offresDesCartes } from '@/lib/offres-cartes'
import { pastillesDesProduits } from '@/lib/pastilles-accueil'
import { lireApercu, periodeServeur } from '@/lib/saison'
import { buildPageMetadata } from '@/lib/seo'

// Refonte 2027, maquette validée par l'utilisateur le 22/12/2026 : grande
// photo, produits les plus vendus avec leurs onglets, rayons en photo, conseil,
// carte cadeau, boutique. Pendant une période de saison décorée, l'accueil
// d'avant la refonte (AccueilSaison) prend la place.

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

// Coffrets de Noël : du 2/11 au 24/12, heure de Paris (lib/coffrets). Hors
// production, ?coffrets_date=2026-11-10 force la date (la page devient alors
// dynamique) ; en production searchParams n'est jamais lu, la home reste en ISR.
async function coffretsDuMoment(searchParams: Promise<Record<string, string | string[] | undefined>>) {
  const env = process.env.VERCEL_ENV
  const forcee = env === 'production' ? undefined : (await searchParams).coffrets_date
  if (!coffretsVisibles(dateCoffrets(forcee, env))) return []
  return getCoffrets().catch(() => [])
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

// Variante de couleur du haut de page en saison (?hero=a|b) : hors production
// seulement, pour comparer sur la preview. En production searchParams n'est
// jamais lu (ISR).
async function varianteHero(searchParams: Promise<Record<string, string | string[] | undefined>>) {
  if (process.env.VERCEL_ENV === 'production') return undefined
  const v = (await searchParams).hero
  return typeof v === 'string' ? v : undefined
}

// Thème forcé (?saison=black-week, puis le cookie posé par le header) : hors
// production seulement, comme ?hero= ; en production, null sans rien lire.
async function apercuAccueil(searchParams: Promise<Record<string, string | string[] | undefined>>) {
  if (process.env.VERCEL_ENV === 'production') return null
  return lireApercu((await searchParams).saison) ?? (await apercuSaison())
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [saison, apercu, coffrets] = await Promise.all([
    getSaison(),
    apercuAccueil(searchParams),
    coffretsDuMoment(searchParams),
  ])
  const periode = periodeServeur(saison, new Date(), apercu)
  const decor = decorSaison(periode?.theme)
  if (periode && decor) {
    return (
      <AccueilSaison
        saison={saison}
        periode={periode}
        decor={decor}
        apercu={apercu}
        variante={await varianteHero(searchParams)}
        coffrets={coffrets}
      />
    )
  }

  // Produits rendus avec la page, SANS <Suspense> (en ISR, le streaming les
  // enverrait dans un bloc caché, invisible sans JS).
  const [produits, offres, montants] = await Promise.all([
    getPlusVendus(PAR_ONGLET),
    offresDesCartes(),
    montantsCarteCadeau(),
  ])
  return (
    <>
      <Heros />
      {produits.length > 0 && <Ventes produits={produits} pastilles={pastillesDesProduits(offres, produits)} />}
      {/* Du 2/11 au 24/12 seulement. */}
      {coffrets.length > 0 && <CoffretsNoelV3 coffrets={coffrets} />}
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
