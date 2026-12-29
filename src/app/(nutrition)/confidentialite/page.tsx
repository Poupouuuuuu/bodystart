import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, Shield, ChevronRight } from 'lucide-react'
import { buildPageMetadata } from '@/lib/seo'
import { CONTACT_EMAIL } from '@/lib/store-info'

export const metadata: Metadata = buildPageMetadata({
  path: '/confidentialite',
  title: 'Politique de confidentialité',
  description: 'Comment BodyStart traite tes données personnelles, conformément au RGPD.',
})

export default function ConfidentialitePage() {
  return (
    <div className="min-h-screen bg-canvas">
      <div className="container py-16 md:py-24 max-w-3xl">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-ink-mute hover:text-spruce -mt-3 mb-7 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Retour à l&apos;accueil
        </Link>

        <div className="bg-white rounded-2xl border border-spruce/10 p-8 md:p-12 mb-10">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 rounded-full bg-sage flex items-center justify-center flex-shrink-0">
              <Shield className="w-6 h-6 text-spruce" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[32px] md:text-[40px] text-spruce break-words">
                Politique de confidentialité
              </h1>
            </div>
          </div>
          {/* Date figée : refléter le dernier vrai changement, pas le jour de la visite. */}
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute border-t border-spruce/10 pt-4">
            Dernière mise à jour : 28 décembre 2026
          </p>
        </div>

        <div className="space-y-6">
          <section className="bg-white rounded-2xl border border-spruce/10 p-8">
            <h2 className="text-xl md:text-2xl text-spruce mb-4">
              Responsable du traitement
            </h2>
            <p className="text-ink leading-relaxed text-base">
              BODYSTART NUTRITION (SASU) dont le siège social est situé 8 Rue du Pont des Landes, 78310 Coignières, est responsable du traitement de vos données personnelles. Contact :{' '}
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="text-spruce font-semibold underline underline-offset-4 hover:text-fresh-deep transition-colors"
              >
                {CONTACT_EMAIL}
              </a>
            </p>
          </section>

          <section className="bg-white rounded-2xl border border-spruce/10 p-8">
            <h2 className="text-xl md:text-2xl text-spruce mb-4">
              Données collectées
            </h2>
            <ul className="space-y-3 list-none">
              {[
                "Données d'identification : prénom, nom, adresse email",
                'Données de livraison : adresse postale, téléphone',
                "Données de commande : historique d'achats, préférences",
                'Données de navigation : cookies, adresse IP (anonymisée)',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-ink">
                  <ChevronRight className="w-4 h-4 text-spruce mt-1 flex-shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </section>

          <section className="bg-white rounded-2xl border border-spruce/10 p-8">
            <h2 className="text-xl md:text-2xl text-spruce mb-4">
              Finalités du traitement
            </h2>
            <p className="text-ink leading-relaxed text-base">
              Vos données sont utilisées pour : le traitement et le suivi des commandes, la gestion de votre compte client, l&apos;envoi de newsletters (avec votre consentement), la mesure d&apos;audience et nos publicités sur Facebook et Instagram (avec votre consentement), l&apos;amélioration de nos services et la prévention des fraudes.
            </p>
          </section>

          <section className="bg-white rounded-2xl border border-spruce/10 p-8">
            <h2 className="text-xl md:text-2xl text-spruce mb-4">
              Conservation des données
            </h2>
            <p className="text-ink leading-relaxed text-base">
              Vos données sont conservées pendant 3 ans à compter de votre dernière interaction avec BODYSTART NUTRITION, ou pendant la durée légalement requise.
            </p>
          </section>

          {CAGNOTTE_OUVERTE && (
            <section className="bg-white rounded-2xl border border-spruce/10 p-8">
              <h2 className="text-xl md:text-2xl text-spruce mb-4">Programme de fidélité</h2>
              <p className="text-ink leading-relaxed text-base">
                Si vous adhérez à la cagnotte, nous traitons votre numéro de téléphone, votre adresse e-mail si vous utilisez l&apos;espace client,
                l&apos;historique de vos achats en boutique et en ligne, ainsi que le solde et les mouvements de votre cagnotte. Ces données servent
                seulement à gérer votre cagnotte et votre niveau. Elles sont conservées tant que votre compte est actif, puis 3 ans après votre
                dernier achat&nbsp;; passé ce délai, votre nom, votre numéro et votre adresse e-mail sont effacés et seuls des montants anonymes
                restent. Elles sont hébergées par nos prestataires (Shopify, Supabase, Vercel).
              </p>
              <p className="mt-4 text-ink leading-relaxed text-base">
                Si vous donnez votre adresse e-mail sur la page ouverte par le QR code de la boutique, elle sert seulement à retrouver votre cagnotte à votre
                première connexion sur le site. Nous n&apos;en gardons qu&apos;une empreinte, qui ne permet pas de lire l&apos;adresse, pendant un an au plus, chez notre prestataire Upstash.
              </p>
            </section>
          )}

          {PARTENAIRES_OUVERTS && (
            <section className="bg-white rounded-2xl border border-spruce/10 p-8">
              <h2 className="text-xl md:text-2xl text-spruce mb-4">Programme partenaires</h2>
              <p className="text-ink leading-relaxed text-base">
                Si vous demandez à devenir partenaire, nous traitons votre prénom, votre activité, votre adresse e-mail, votre téléphone, votre compte
                Instagram ou votre site et votre ville, si vous les donnez. Une fois votre code activé, nous traitons aussi votre nom, votre pays de résidence
                fiscale, votre adresse postale et votre numéro SIRET si vous les donnez, l&apos;accord que vous avez accepté et le relevé de vos commissions. Ces données servent à
                gérer votre code, à calculer et verser vos commissions, et à faire les déclarations fiscales prévues par la loi. Vos
                coordonnées (nom, e-mail, téléphone, réseaux sociaux) sont conservées tant que vous êtes partenaire, puis archivées pendant 5 ans après la fin
                du partenariat (délai de prescription, article L110-4 du Code de commerce) avant d&apos;être supprimées. L&apos;accord que vous avez accepté,
                les ventes réalisées avec votre code et le relevé des commissions versées en bons d&apos;achat sont des pièces comptables&nbsp;: ils sont
                conservés 10 ans à compter de la clôture de l&apos;exercice de la dernière commission versée (article L123-22 du Code de commerce), avec votre
                nom ou votre raison sociale et les informations que l&apos;accord contient (adresse postale, adresse e-mail, pays, SIRET). Une demande refusée est effacée dans le mois
                qui suit le refus. Elles sont hébergées par nos prestataires (Shopify, Supabase, Vercel).
              </p>
            </section>
          )}

          <section className="bg-white rounded-2xl border border-spruce/10 p-8">
            <h2 className="text-xl md:text-2xl text-spruce mb-4">
              Vos droits
            </h2>
            <p className="text-ink leading-relaxed text-base mb-4">
              Conformément au RGPD, vous disposez des droits suivants :
            </p>
            <ul className="space-y-3 list-none">
              {[
                "Droit d'accès à vos données",
                'Droit de rectification',
                'Droit à l\'effacement ("droit à l\'oubli")',
                'Droit à la portabilité',
                "Droit d'opposition au traitement",
                'Droit de retirer votre consentement à tout moment',
              ].map((right) => (
                <li key={right} className="flex items-start gap-3 text-ink">
                  <ChevronRight className="w-4 h-4 text-spruce mt-1 flex-shrink-0" />
                  {right}
                </li>
              ))}
            </ul>
            <p className="mt-6 text-ink">
              Pour exercer ces droits, contactez-nous :{' '}
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="text-spruce font-semibold underline underline-offset-4 hover:text-fresh-deep transition-colors"
              >
                {CONTACT_EMAIL}
              </a>
            </p>
            <p className="mt-4 text-ink leading-relaxed">
              Vous disposez également du droit d&apos;introduire une réclamation auprès de la CNIL :{' '}
              <a
                href="https://www.cnil.fr"
                target="_blank"
                rel="noopener noreferrer"
                className="text-spruce font-semibold underline underline-offset-4 hover:text-fresh-deep transition-colors"
              >
                www.cnil.fr
              </a>
              .
            </p>
          </section>

          <section className="bg-white rounded-2xl border border-spruce/10 p-8">
            <h2 className="text-xl md:text-2xl text-spruce mb-4">
              Sous-traitants et transferts
            </h2>
            <p className="text-ink leading-relaxed text-base">
              Pour fournir nos services, nous faisons appel à des sous-traitants : Shopify
              (hébergement de la boutique et traitement des commandes), nos prestataires de
              paiement (Shopify Payments) et de livraison (Colissimo, Mondial Relay,
              Chronopost). Certaines
              de ces données peuvent être transférées en dehors de l&apos;Union européenne ;
              dans ce cas, ces transferts sont encadrés par des garanties appropriées (clauses
              contractuelles types de la Commission européenne ou mécanismes équivalents).
            </p>
            <p className="mt-4 text-ink leading-relaxed text-base">
              Quand vous saisissez une adresse, le texte tapé est envoyé au service public
              d&apos;adresses (IGN) pour vous proposer la bonne, sans votre nom ni votre e-mail.
            </p>
          </section>

          <section className="bg-white rounded-2xl border border-spruce/10 p-8">
            <h2 className="text-xl md:text-2xl text-spruce mb-4">
              Mesure d&apos;audience (Google Analytics 4)
            </h2>
            <p className="text-ink leading-relaxed text-base">
              Avec votre consentement, nous utilisons Google Analytics 4 (fourni par Google
              Ireland Limited) pour mesurer l&apos;audience du site : pages consultées, parcours de
              navigation et événements e-commerce (vues de produits, ajouts au panier). Cela nous
              aide à améliorer le site et nos fiches produit.
            </p>
            <ul className="mt-4 space-y-3 list-none">
              {[
                "Finalité : mesure d'audience et amélioration du site, à l'exclusion de toute publicité ciblée.",
                "Base légale : votre consentement (article 6.1.a du RGPD), recueilli via le bandeau cookies. Aucun script de mesure n'est chargé tant que vous n'avez pas accepté : aucun cookie ni aucune requête vers Google avant ce choix.",
                "Données traitées : un identifiant de mesure pseudonyme, les pages vues et les événements, l'adresse IP étant tronquée par Google.",
                'Conservation : les données de mesure d’audience sont conservées 14 mois maximum.',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-ink">
                  <ChevronRight className="w-4 h-4 text-spruce mt-1 flex-shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-6 text-ink leading-relaxed">
              Avec ce même accord, nous gardons sur votre appareil, 30 jours au plus, le site ou la
              campagne qui vous a amené chez nous et la première page vue. Si vous commandez, ces
              informations sont jointes à votre commande.
            </p>
            <p className="mt-6 text-ink leading-relaxed">
              Vous pouvez retirer votre consentement à tout moment avec le lien « Gérer mes
              cookies » en bas de chaque page, ou installer le{' '}
              <a
                href="https://tools.google.com/dlpage/gaoptout"
                target="_blank"
                rel="noopener noreferrer"
                className="text-spruce font-semibold underline underline-offset-4 hover:text-fresh-deep transition-colors"
              >
                module de désactivation de Google Analytics
              </a>
              . Ces données pouvant être transférées hors de l&apos;Union européenne, le transfert
              est encadré par des garanties appropriées (clauses contractuelles types).
            </p>
          </section>

          <section className="bg-white rounded-2xl border border-spruce/10 p-8">
            <h2 className="text-xl md:text-2xl text-spruce mb-4">
              Publicité (pixel Meta)
            </h2>
            <p className="text-ink leading-relaxed text-base">
              Avec votre consentement, nous utilisons le pixel Meta, fourni par Meta Platforms
              Ireland Limited (Merrion Road, Dublin 4, Irlande). Il mesure l&apos;efficacité de nos
              publicités sur Facebook et Instagram et nous permet d&apos;y montrer les produits que
              vous avez consultés sur notre site.
            </p>
            <ul className="mt-4 space-y-3 list-none">
              {[
                'Finalité : mesure et personnalisation de nos publicités sur Facebook et Instagram.',
                "Base légale : votre consentement (article 6.1.a du RGPD et article 82 de la loi Informatique et Libertés), recueilli via le bandeau cookies (choix « Publicité »). Aucun script Meta n'est chargé tant que vous n'avez pas accepté : aucun cookie ni aucune requête vers Meta avant ce choix.",
                "Données transmises à Meta : un identifiant de navigateur (cookie _fbp, et _fbc si vous arrivez depuis une publicité Meta), les pages vues, les produits consultés et ajoutés au panier (identifiant, nom, prix), votre adresse IP et les informations techniques de votre navigateur.",
                'Responsabilité : BodyStart et Meta Platforms Ireland sont responsables conjoints de la collecte et de la transmission de ces données. Meta les traite ensuite pour son propre compte, selon sa politique de confidentialité.',
                'Paiement : sur la page de paiement hébergée par Shopify, le même pixel peut mesurer les commandes, selon les choix faits dans le bandeau cookies de Shopify.',
                'Conservation : les cookies _fbp et _fbc expirent au bout de 90 jours.',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-ink">
                  <ChevronRight className="w-4 h-4 text-spruce mt-1 flex-shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-6 text-ink leading-relaxed">
              Vous pouvez retirer votre consentement à tout moment avec le lien « Gérer mes
              cookies » en bas de chaque page. Meta Platforms Ireland peut transférer ces données
              à Meta Platforms, Inc. aux États-Unis : ce transfert est encadré par le cadre de
              protection des données UE-États-Unis (Data Privacy Framework), auquel Meta
              Platforms, Inc. est certifiée, et par des clauses contractuelles types. Politique
              de confidentialité de Meta :{' '}
              <a
                href="https://www.facebook.com/privacy/policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-spruce font-semibold underline underline-offset-4 hover:text-fresh-deep transition-colors"
              >
                facebook.com/privacy/policy
              </a>
              .
            </p>
          </section>

          <section className="bg-white rounded-2xl border border-spruce/10 p-8">
            <h2 className="text-xl md:text-2xl text-spruce mb-4">
              Cookies
            </h2>
            <p className="text-ink leading-relaxed text-base">
              Notre site utilise des cookies essentiels au fonctionnement du site (panier, session) et des cookies de mesure d&apos;audience et de publicité (avec votre consentement). Consultez notre{' '}
              <Link
                href="/cookies"
                className="text-spruce font-semibold underline underline-offset-4 hover:text-fresh-deep transition-colors"
              >
                politique cookies
              </Link>{' '}
              pour plus de détails.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
