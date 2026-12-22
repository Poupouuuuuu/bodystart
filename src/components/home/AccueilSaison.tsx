import HautAccueil from '@/components/home/accueil/HautAccueil'
import MeilleuresVentes from '@/components/home/accueil/MeilleuresVentes'
import RayonsAccueil from '@/components/home/accueil/RayonsAccueil'
import BarreConfiance from '@/components/home/accueil/BarreConfiance'
import TrouveTonProduit from '@/components/home/accueil/TrouveTonProduit'
import BandeauParrainageV2 from '@/components/home/v2/BandeauParrainageV2'
import BoutiqueGalleryV2 from '@/components/home/v2/BoutiqueGalleryV2'
import StoreCallV2 from '@/components/home/v2/StoreCallV2'
import CoffretsNoelV3 from '@/components/home/v3/CoffretsNoelV3'
import NosGuidesV3 from '@/components/home/v3/NosGuidesV3'
import type { DecorSaisonPremium } from '@/components/saison/decors'
import SelectionSaison from '@/components/saison/SelectionSaison'
import Reveal from '@/components/ui/Reveal'
import { getCollectionByHandle } from '@/lib/shopify'
import type { ShopifyProduct } from '@/lib/shopify/types'
import { getVedettesAccueil } from '@/lib/shopify/vedettes'
import { getRayonsAccueil, type RayonAccueil } from '@/lib/shopify/rayons-accueil'
import { offresDesCartes } from '@/lib/offres-cartes'
import { pastillesDesProduits } from '@/lib/pastilles-accueil'
import { COFFRETS_CHEMIN } from '@/lib/coffrets'
import { finPeriode, indexPeriode, type ApercuSaison, type PeriodeSaison } from '@/lib/saison'
import { dernierJour, periodeOffreServeur } from '@/lib/offre-accueil'
import { composerSelection, MEILLEURES_VENTES_AFFICHEES } from '@/lib/selection-saison'

// Vedettes lues une fois : les 2 premières dans le haut de page, les 5
// suivantes dans la piste « Ce qui part vite », 3 de plus pour la sélection de
// saison, sans doublon. Rendues sans <Suspense> (en ISR, le streaming enverrait
// la section dans un bloc caché, invisible sans JS).
const CARTES_HAUT = 2
const PRODUITS_PISTE = CARTES_HAUT + MEILLEURES_VENTES_AFFICHEES
const PLACES_VEDETTES = PRODUITS_PISTE + 3

/**
 * Accueil d'une période décorée (metafield bodystart.saison : Halloween, Black
 * Week, Noël), mise en page du 28/11/2026 inchangée. La refonte 2027 ne touche
 * pas aux thèmes de saison (Gestion, 22/12/2026) : tant qu'ils n'ont pas leur
 * version, l'accueil reprend cette page le temps de la période.
 */
export default async function AccueilSaison({
  saison,
  periode,
  decor,
  apercu,
  variante,
  coffrets,
}: {
  saison: PeriodeSaison[]
  periode: PeriodeSaison
  decor: DecorSaisonPremium
  apercu: ApercuSaison | null
  /** Palette du haut de page (`?hero=a|b`, hors production). */
  variante?: string
  coffrets: ShopifyProduct[]
}) {
  const [vedettesBrutes, collectionPacks, rayons, offres] = await Promise.all([
    getVedettesAccueil(PLACES_VEDETTES),
    getCollectionByHandle('packs', 24).catch(() => null),
    getRayonsAccueil(),
    offresDesCartes(),
  ])
  // Fiches dont toutes les variantes sont à 0 (vendables en précommande) :
  // hors des blocs de l'accueil, les suivantes du metafield prennent la place.
  const vedettes = vedettesBrutes.filter((p) => !p.carte?.epuise)
  const now = new Date()
  // Offre du haut de page (lib/offre-accueil) : période rendue ici, puis
  // recalculée à l'heure du navigateur (OffreAccueil, modèle du header).
  const periodeOffre = periodeOffreServeur(saison, now, apercu)
  const offre = {
    periodes: saison,
    rang: indexPeriode(saison, periodeOffre),
    dernierJour: dernierJour(periodeOffre, now),
    apercu,
    previsualisation: process.env.VERCEL_ENV !== 'production',
  }
  // Cartes du haut (ordinateur) et piste : vedettes dans l'ordre du
  // metafield. Pastille « Offerte dès 100 € » sur le cadeau d'un palier de la
  // période en cours (lib/offres-cartes, comme /products), jusqu'à sa fin.
  const piste = vedettes.slice(0, PRODUITS_PISTE)
  const pastilles = pastillesDesProduits(offres, piste)
  const cartesHaut = piste.length >= CARTES_HAUT ? piste.slice(0, CARTES_HAUT) : []

  // Packs : collection `packs`, comme la page /packs (mêmes cartes). En
  // saison, ils vont dans la sélection, dont les vedettes ne répètent ni les
  // meilleures ventes ni un produit déjà contenu dans un pack.
  const tousPacks = collectionPacks?.products?.nodes ?? []
  // Rayons : 6 pages /categories, puis les packs, puis les coffrets de Noël
  // pendant la période Noël seulement (liste de Gestion).
  const tuiles: RayonAccueil[] = [
    ...rayons,
    ...(tousPacks.length > 0
      ? [{ cle: 'packs', label: 'Packs', sousTitre: 'Plusieurs produits, un prix', href: '/packs', image: tousPacks[0].featuredImage ?? null }]
      : []),
    ...(periodeOffre?.theme === 'noel' && coffrets.length > 0
      ? [{ cle: 'coffrets', label: 'Coffrets de Noël', sousTitre: 'Prêts à offrir', href: COFFRETS_CHEMIN, image: coffrets[0].featuredImage ?? null, fondBlanc: true }]
      : []),
  ]
  const selection = composerSelection(tousPacks, vedettes, [
    ...piste.map((p) => p.handle),
    ...tousPacks.flatMap((p) =>
      p.variants.nodes.flatMap((v) => v.components?.nodes.map((c) => c.productVariant.product.handle) ?? [])
    ),
  ])
  const { Separateur, SousHero } = decor
  return (
    <>
      {/* 1. Offre (LCP texte, rendu immédiat, jamais dans <Reveal>) */}
      <HautAccueil decor={decor} variante={variante} offre={offre} cartes={cartesHaut} pastilles={pastilles} />
      {/* Bande de saison juste sous le haut de page (Noël : guirlande). */}
      {SousHero && <SousHero />}

      {/* 2. Meilleures ventes, rayons, confiance : dans le premier écran et
             le suivant, SANS <Reveal> ni <Suspense> (visibles tout de suite). */}
      <MeilleuresVentes products={piste.slice(cartesHaut.length)} pastilles={pastilles} />
      <RayonsAccueil rayons={tuiles} />
      <BarreConfiance />

      <Separateur />

      {/* 3. Coffrets de Noël (du 2/11 au 24/12, rien sinon), puis les packs :
             sélection de saison (packs et vedettes). */}
      {coffrets.length > 0 && (
        <Reveal>
          <CoffretsNoelV3 coffrets={coffrets} />
        </Reveal>
      )}
      <Reveal>
        <SelectionSaison
          packs={selection.packs}
          produits={selection.produits}
          surTitre={`Jusqu'au ${finPeriode(periode)}`}
          {...decor.selection}
        />
      </Reveal>

      <Separateur />

      {/* 4. Trouve ton produit en 1 min (questionnaire /conseil) */}
      <Reveal>
        <TrouveTonProduit />
      </Reveal>

      <Separateur />

      {/* 5. La boutique : vraies photos (carrousel), puis infos pratiques */}
      <Reveal>
        <BoutiqueGalleryV2 />
      </Reveal>
      <Reveal>
        <StoreCallV2 />
      </Reveal>

      <Separateur />

      {/* 6. Le blog : nos guides (maillage, audit SEO du 10/10/2026) */}
      <Reveal>
        <NosGuidesV3 />
      </Reveal>

      {/* 7. Parrainage (programme fidélité) */}
      <Reveal>
        <BandeauParrainageV2 />
      </Reveal>
    </>
  )
}
