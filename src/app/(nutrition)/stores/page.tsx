import type { Metadata } from 'next'
import Link from 'next/link'
import Image from '@/components/ui/Image'
import {
  MapPin,
  Phone,
  Mail,
  Clock,
  Navigation,
  ChevronDown,
  Star,
} from 'lucide-react'
import { BODY_START_STORES } from '@/lib/shopify/types'
import StoreStatusV2 from '@/components/stores/StoreStatusV2'
import { buildPageMetadata } from '@/lib/seo'
import { CONTACT_EMAIL, GOOGLE_DIRECTIONS_URL, GOOGLE_LISTING_URL } from '@/lib/store-info'
import { getGoogleRating, formatRating } from '@/lib/shopify/google-rating'
import OffreBoutique from '@/components/stores/OffreBoutique'
import EnRayon from '@/components/stores/EnRayon'
import { datesLimitesActives, envoiFetesActif, horairesFetesActifs, joursSpeciauxAVenir, OFFRE_BOUTIQUE, offreBoutiqueActive } from '@/lib/fermetures'
import { coupuresEnCache } from '@/lib/shopify/saison'
import { formatHeure } from '@/lib/store-hours'
import { VILLES_DESSERVIES } from '@/lib/zone-locale'
import DatesLimitesNoel from '@/components/fetes/DatesLimitesNoel'
import { getMoyensPaiement } from '@/lib/shopify/paiement'
import type { MoyensPaiement } from '@/lib/paiement'
import { TARIFS_LIVRAISON } from '@/lib/shipping'

// ─── SEO ──────────────────────────────────────────────────────────
export const metadata: Metadata = {
  ...buildPageMetadata({
    path: '/stores',
    title: 'Boutique BodyStart, anciennement BodyFit Coignières (78)',
    description:
      'Protéines, créatine et compléments à Coignières (78310), anciennement BodyFit Coignières. Conseil gratuit, ouvert du lundi au samedi, retrait immédiat.',
  }),
  // Title exact demandé (bypass du template '%s | BodyStart' du root layout).
  // « anciennement BodyFit Coignières » : capte les recherches sur l'ancien nom (demande Adam, 25/09/2026).
  title: {
    absolute: 'Boutique BodyStart, anciennement BodyFit Coignières (78)',
  },
}

// ─── Données boutique ─────────────────────────────────────────────
const ADDRESS_LINE = '8 Rue du Pont des Landes, 78310 Coignières'
const PHONE_DISPLAY = '07 61 84 75 80'
const PHONE_TEL = '+33761847580'
const EMAIL = CONTACT_EMAIL
// Ouvert aussi les jours fériés, 11 h à 19 h ; seul le dimanche est fermé,
// même quand un férié tombe un dimanche (décision du 02/11/2026).
/** Villes de la page boutique (Gestion, 24/12/2026). Trajets : lib/zone-locale, les mêmes que sur la page Yvelines. */
const VILLES_VOISINES = ['Maurepas', 'Élancourt', 'Trappes', 'Rambouillet', 'Plaisir'].flatMap((nom) => VILLES_DESSERVIES.filter((v) => v.nom === nom))
const HOURS_DISPLAY = 'Du lundi au samedi · 11\u00a0h à 19\u00a0h, jours fériés compris (fermé le dimanche)'
/** Quand des jours fermés sont annoncés juste dessous : sinon les deux lignes se contredisent. */
const HOURS_AVEC_EXCEPTIONS = 'Du lundi au samedi · 11\u00a0h à 19\u00a0h (fermé le dimanche)'
const MAPS_DIRECTIONS = GOOGLE_DIRECTIONS_URL
const MAPS_EMBED =
  'https://maps.google.com/maps?q=48.736836,1.909592&z=17&ie=UTF8&iwloc=&output=embed'

// Le Store lui-même est déclaré une seule fois, dans le layout (même @id sur
// toutes les pages, src/lib/jsonld/local.ts). Ici : la FAQ visible, mot pour mot.
function faqBoutique(paiement: MoyensPaiement) {
  return [
    {
      q: 'C’est bien l’ancienne boutique BodyFit ?',
      a: 'Oui. Même adresse à Coignières, même passion du conseil. On a simplement changé de nom pour BodyStart Nutrition.',
    },
    {
      q: 'Où se garer ?',
      a: 'Un grand parking est disponible devant la boutique.',
    },
    {
      q: 'Quels moyens de paiement acceptez-vous ?',
      // Boutique : terminal de paiement et caisse. Site : moyens lus dans Shopify (lib/shopify/paiement).
      a: `En boutique\u00a0: carte bancaire (CB, Visa, Mastercard) et espèces. Sur le site\u00a0: ${paiement.texte}.`,
    },
    {
      q: 'Le retrait en boutique est-il vraiment gratuit ?',
      a: "Oui, gratuit et immédiat pour les produits en stock, aux heures d'ouverture. Tu commandes en ligne, tu récupères en boutique sans frais.",
    },
    {
      q: 'Y a-t-il un magasin de compléments alimentaires près de Trappes, Maurepas, Élancourt, Plaisir ou Rambouillet ?',
      a: "Oui : BodyStart Nutrition, au 8 rue du Pont des Landes à Coignières. En voiture, hors heures de pointe, on est à une dizaine de minutes de Maurepas, Élancourt et Trappes, à un quart d'heure de Rambouillet et à une vingtaine de minutes de Plaisir. Ouvert du lundi au samedi, de 11 h à 19 h.",
    },
    {
      q: 'Je viens de Rambouillet : vous livrez chez moi ?',
      a: `Oui, partout en France, en point relais ou à domicile. ${TARIFS_LIVRAISON} Si tu passes par Coignières, le retrait en boutique est gratuit et immédiat.`,
    },
  ]
}

const faqJsonLd = (faq: { q: string; a: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faq.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: a },
  })),
})

const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 bg-fresh text-white font-semibold text-[15px] px-7 py-3.5 rounded-full transition-colors hover:bg-fresh-deep'
const BTN_OUTLINE =
  'inline-flex items-center justify-center gap-2 border border-spruce text-spruce font-semibold text-[15px] px-7 py-3.5 rounded-full transition-colors hover:bg-spruce/5'
// mustard-ink (pas mustard) : le jaune #C9A227 tombait à 2,28:1 sur canvas —
// mustard = fond de badge uniquement, jamais couleur de texte sur surface claire.
const EYEBROW = 'text-[11px] font-semibold uppercase tracking-[0.2em] text-mustard-ink mb-3'

export default async function StoresPage() {
  const store = BODY_START_STORES[0]
  // Jours spéciaux, horaires des fêtes et dates limites de Noël
  // (lib/fermetures) : la page est régénérée toutes les 15 min, tout disparaît seul.
  const maintenant = new Date()
  const joursSpeciaux = joursSpeciauxAVenir(maintenant)
  const fetes = horairesFetesActifs(maintenant)
  const datesLimites = datesLimitesActives(maintenant)
  const envoiFetes = envoiFetesActif(maintenant)
  const enOffre = offreBoutiqueActive(maintenant)
  const [rating, paiement, coupes] = await Promise.all([
    getGoogleRating(),
    getMoyensPaiement(),
    enOffre ? coupuresEnCache().catch((): string[] => []) : Promise.resolve<string[]>([]),
  ])
  const FAQ = faqBoutique(paiement)

  return (
    <div className="bg-canvas min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(FAQ)) }}
      />

      {/* ─── 1. Hero court (sans photo) ─── */}
      <section className="pt-12 md:pt-16 pb-8">
        <div className="container">
          <div className="max-w-2xl">
            <p className={EYEBROW}>Coignières · 78</p>
            <h1 className="text-[34px] sm:text-[42px] lg:text-[52px] text-spruce mb-5">
              Notre boutique à Coignières&nbsp;: adresse, horaires et accès
            </h1>
            <p className="text-ink-mute text-[16px] md:text-[18px] leading-[1.6]">
              Sport &amp; santé, le bon conseil près de chez toi, ouvert du lundi au
              samedi. Anciennement BodyFit Coignières.
            </p>
          </div>
        </div>
      </section>

      <OffreBoutique visible={enOffre && !coupes.includes(OFFRE_BOUTIQUE.cle)} />

      {/* ─── 2. La boutique (cœur de la page) ─── */}
      <section className="pb-16 md:pb-20">
        <div className="container">
          {/* Une seule boutique (la 2ᵉ n'est plus d'actualité, 08/10/2026).
              Photo de la boutique à droite de la carte sur ordinateur, à sa
              hauteur ; dessous sur mobile (adresse et horaires d'abord). */}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="max-w-3xl bg-white rounded-2xl border border-spruce/10 p-6 md:p-8 flex flex-col">
              <StoreStatusV2 hours={store.hours} />

              <h2 className="text-[22px] md:text-[26px] text-spruce mt-4">
                BodyStart Nutrition · Coignières
              </h2>

              <ul className="mt-5 space-y-4">
                <li className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-spruce flex-shrink-0 mt-0.5" />
                  <span className="text-[15px] text-ink">{ADDRESS_LINE}</span>
                </li>
                <li className="flex items-start gap-3">
                  <Clock className="w-5 h-5 text-spruce flex-shrink-0 mt-0.5" />
                  <span className="text-[15px] text-ink">
                    {fetes || joursSpeciaux.length > 0 ? HOURS_AVEC_EXCEPTIONS : HOURS_DISPLAY}
                    {fetes ? (
                      <span id="horaires-fetes" className="mt-2 block scroll-mt-28">
                        <span className="block font-semibold text-spruce">Horaires des fêtes</span>
                        {fetes.lignes.map((l) => (
                          <span key={l} className="block text-[14px]">
                            {l}
                          </span>
                        ))}
                        <span className="mt-1 block text-[13px] text-ink-mute">{fetes.exception}</span>
                      </span>
                    ) : (
                      joursSpeciaux.map((j) => (
                        <span key={j.date} className="mt-1 block font-semibold text-spruce">
                          {j.horaires
                            ? `Horaires spéciaux le ${j.libelle}\u00a0: ${formatHeure(j.horaires.ouvre)} à ${formatHeure(j.horaires.ferme)}`
                            : `Fermeture exceptionnelle le ${j.libelle}`}
                        </span>
                      ))
                    )}
                  </span>
                </li>
                {/* Téléphone et email : cibles de 44 px de haut. -my-2 garde le rythme de la
                    liste (zones qui se touchent sans se chevaucher avec space-y-4) ; mt-1 recentre l'icône. */}
                <li className="flex items-start gap-3">
                  <Phone className="w-5 h-5 text-spruce flex-shrink-0 mt-1" />
                  <a
                    href={`tel:${PHONE_TEL}`}
                    className="inline-flex min-h-[44px] -my-2 items-center text-[15px] text-ink hover:text-spruce transition-colors"
                  >
                    {PHONE_DISPLAY}
                  </a>
                </li>
                <li className="flex items-start gap-3">
                  <Mail className="w-5 h-5 text-spruce flex-shrink-0 mt-1" />
                  <a
                    href={`mailto:${EMAIL}`}
                    className="inline-flex min-h-[44px] -my-2 items-center text-[15px] text-ink hover:text-spruce transition-colors break-words"
                  >
                    {EMAIL}
                  </a>
                </li>
              </ul>

              <DatesLimitesNoel compact lignes={datesLimites} envoi={envoiFetes} className="mt-6" />

              <div className="flex flex-wrap gap-3 mt-7">
                <a href={MAPS_DIRECTIONS} target="_blank" rel="noopener noreferrer" className={BTN_PRIMARY}>
                  <Navigation className="w-4 h-4" />
                  Itinéraire
                </a>
                <a href={`tel:${PHONE_TEL}`} className={BTN_OUTLINE}>
                  <Phone className="w-4 h-4" />
                  Appeler
                </a>
              </div>

              <a
                href={GOOGLE_LISTING_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 self-start text-[14px] font-semibold text-spruce underline underline-offset-4 hover:text-fresh-deep"
              >
                <Star className="h-4 w-4 fill-mustard text-mustard" aria-hidden="true" />
                {formatRating(rating)}/5 · Lire nos {rating.count} avis Google
              </a>

              <ul className="flex flex-wrap gap-2 mt-7 pt-6 border-t border-spruce/10">
                {['Vente sur place', 'Retrait gratuit et immédiat', 'Paiement CB'].map((s) => (
                  <li
                    key={s}
                    className="inline-flex items-center bg-sage text-spruce text-[12px] font-semibold px-3 py-1.5 rounded-full"
                  >
                    {s}
                  </li>
                ))}
              </ul>
            </div>

            {/* Case verticale : 4:5 sous la carte, hauteur de la carte à côté
                (22rem de large, environ 2:3). Chargement différé : sous le pli
                sur mobile, où le titre reste l'élément LCP. */}
            <div className="relative aspect-[4/5] w-full sm:max-w-sm lg:max-w-none lg:aspect-auto rounded-2xl overflow-hidden border border-spruce/10">
              <Image
                src="/boutique/presentoir-nutrimuscle.webp"
                alt="Présentoir Nutrimuscle au centre de la boutique BodyStart Nutrition à Coignières : Native Iso Blend, Protimuscle, protéine d'œuf et crème de riz"
                fill
                sizes="(min-width: 1024px) 352px, (min-width: 640px) 384px, calc(100vw - 32px)"
                className="object-cover object-[50%_40%]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ─── 3. Nous trouver (carte Google Maps, sans photo) ─── */}
      <section className="pb-16 md:pb-20">
        <div className="container">
          <div className="mb-7 max-w-2xl">
            <h2 className="text-[28px] md:text-[36px] text-spruce">
              Nous trouver
            </h2>
          </div>

          <div className="rounded-2xl overflow-hidden border border-spruce/10 aspect-[16/9] md:aspect-[21/9] bg-sage/30">
            <iframe
              src={MAPS_EMBED}
              className="w-full h-full border-0"
              allowFullScreen
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              title="BodyStart Nutrition · Coignières"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mt-5">
            <p className="text-[14px] text-ink-mute">À 2 min de la N10 · Grand parking devant la boutique</p>
            <a href={MAPS_DIRECTIONS} target="_blank" rel="noopener noreferrer" className={BTN_PRIMARY}>
              <Navigation className="w-4 h-4" />
              Voir l&apos;itinéraire
            </a>
          </div>
        </div>
      </section>

      {/* ─── Villes voisines ─── */}
      <section className="pb-16 md:pb-20">
        <div className="container">
          <h2 className="text-[28px] md:text-[36px] text-spruce">Venir depuis les villes voisines</h2>
          <p className="mt-4 max-w-2xl text-[16px] leading-[1.6] text-ink-mute">
            La boutique est à Coignières, à 2 minutes de la N10, avec un grand parking devant. Temps en voiture depuis la mairie de chaque ville, hors
            heures de pointe.
          </p>
          <EnRayon className="mt-4 max-w-2xl text-[16px] leading-[1.7] text-ink" />
          <ul className="mt-6 max-w-3xl border-t border-ligne">
            {VILLES_VOISINES.map((v) => (
              <li key={v.nom} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-ligne py-4">
                <span className="text-[17px] font-semibold text-ink">Depuis {v.nom}</span>
                <span className="text-[16px] text-ink">
                  environ {Math.round(v.km)}&nbsp;km, {v.minutes}&nbsp;min
                </span>
                {v.guide && (
                  <Link href={`/blog/${v.guide.slug}`} className="inline-flex min-h-[44px] w-full items-center text-[15px] text-spruce underline underline-offset-[3px]">
                    {v.guide.titre}
                  </Link>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-6 max-w-2xl text-[16px] leading-[1.6] text-ink-mute">
            Tu peux aussi commander en ligne et passer récupérer ta commande&nbsp;: le retrait est gratuit et immédiat pour les produits en stock, aux heures
            d&apos;ouverture.
          </p>
          <Link href="/complements-alimentaires-yvelines" className="mt-2 inline-flex min-h-[44px] items-center text-[16px] font-semibold text-spruce underline underline-offset-4">
            Les autres villes des Yvelines
          </Link>
        </div>
      </section>

      {/* ─── 4. FAQ locale ─── */}
      <section className="py-16 md:py-24">
        <div className="container">
          <div className="max-w-3xl mx-auto">
            <div className="mb-8">
              <p className={EYEBROW}>Questions fréquentes</p>
              <h2 className="text-[28px] md:text-[36px] text-spruce">
                Bon à savoir
              </h2>
            </div>

            <div className="space-y-3">
              {FAQ.map(({ q, a }) => (
                <details
                  key={q}
                  className="group bg-white rounded-2xl border border-spruce/10 px-5 md:px-6"
                >
                  <summary className="flex items-center justify-between gap-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden py-4 md:py-5 text-[15px] font-semibold text-ink">
                    {q}
                    <ChevronDown className="w-4 h-4 text-spruce flex-shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="text-[14px] text-ink-mute leading-[1.65] pb-5">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
