import Link from 'next/link'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import {
  COLISSIMO,
  LIVRAISON_LOCALE,
  POINT_RELAIS,
  PRIX_DOMICILE,
  PRIX_RELAIS,
  RESEAUX_RELAIS,
  formatShippingPrice,
} from '@/lib/shipping'
import { CONNEXION_PAR_CODE } from '@/lib/connexion-code/config'
import { CONTACT_EMAIL } from '@/lib/store-info'
import { getMoyensPaiement } from '@/lib/shopify/paiement'
import type { MoyensPaiement } from '@/lib/paiement'
import { VALIDITE_CARTE } from '@/lib/carte-cadeau'

const SEUIL_RELAIS = formatShippingPrice(POINT_RELAIS.freeFromCents!)
const SEUIL_DOMICILE = formatShippingPrice(COLISSIMO.freeFromCents!)

// Moyens de paiement lus dans Shopify (lib/shopify/paiement) : la réponse suit la caisse.
function faqItems(paiement: MoyensPaiement) {
  return [
    {
      category: 'Commandes & Livraison',
      questions: [
        { q: 'Quels sont les délais de livraison ?', a: `Point relais (${RESEAUX_RELAIS}) : ${POINT_RELAIS.delayLabel}. Colissimo (domicile) : ${COLISSIMO.delayLabel}. Click & Collect : retrait immédiat en boutique si le produit est en stock, sinon prêt au plus tard sous 2 h.` },
        { q: 'La livraison est-elle gratuite ?', a: `Elle est offerte dès ${SEUIL_RELAIS} d'achat en point relais (${RESEAUX_RELAIS}) et dès ${SEUIL_DOMICILE} à domicile (Colissimo). En dessous, c'est ${PRIX_RELAIS} en point relais et ${PRIX_DOMICILE} à domicile. On compte le prix des produits après remise, hors carte cadeau. Le Click & Collect est toujours gratuit. Autour de Coignières, on peut aussi te livrer nous-mêmes le soir même pour ${formatShippingPrice(LIVRAISON_LOCALE.priceCents)}.` },
        { q: 'Comment suivre ma commande ?', a: 'Tu recevras un email avec ton numéro de suivi dès l\'expédition de ton colis. Tu peux aussi consulter ton espace client.' },
        { q: 'Comment fonctionne le Click & Collect ?', a: 'Dans le panier, coche « Je viens le chercher à Coignières », ou choisis le retrait en boutique au paiement. Si tes produits sont en stock en boutique, tu peux les retirer tout de suite, aux heures d\'ouverture ; sinon ta commande est prête au plus tard sous 2 h. Présente ton email de confirmation en boutique pour retirer tes produits.' },
        { q: 'Comment choisir mon point relais ?', a: `Au moment de payer. Choisis « Point de retrait »\u00a0: une carte te montre les relais ${RESEAUX_RELAIS} près de chez toi, avec leurs horaires. Tu choisis le tien, puis tu paies, par carte, Apple Pay ou PayPal. Les boutons de paiement rapide tout en haut de la page ne proposent pas les points relais\u00a0: descends jusqu'au choix de la livraison.` },
      ],
    },
    {
      category: 'Produits & Conseils',
      questions: [
        { q: 'Vos produits conviennent-ils aux végétariens/végétaliens ?', a: 'Certains de nos produits sont végétariens ou végétaliens. Chaque fiche produit précise les informations relatives au régime alimentaire.' },
        { q: 'Comment choisir le bon complément pour mon objectif ?', a: 'Fais le point en une minute avec notre guide conseil\u00a0: ton objectif, ton budget et ta fréquence d\'entraînement, et il te propose une sélection en stock à la boutique. Tu peux aussi parcourir nos catégories (Protéines, Créatine, …) ou venir en boutique, où nos conseillers te guideront personnellement.' },
        { q: 'Les produits sont-ils contrôlés antidopage ?', a: 'Nous sélectionnons des produits de qualité. Consulte les fiches produits pour les certifications spécifiques. En cas de doute, consulte la liste de l\'AFLD.' },
        { q: 'Peut-on cumuler plusieurs compléments ?', a: 'Oui, mais nous recommandons de demander l\'avis d\'un professionnel de santé avant d\'associer plusieurs produits. Nos conseillers en boutique peuvent t\'aider.' },
      ],
    },
    {
      category: 'Compte & Paiement',
      questions: [
        {
          q: 'Comment créer un compte ?',
          a: CONNEXION_PAR_CODE
            ? "Touche l'icône compte en haut à droite et entre ton e-mail. Tu reçois un code, tu le tapes, et ton compte est prêt. C'est gratuit, sans mot de passe."
            : 'Touche l\'icône compte en haut à droite puis "Créer un compte". Renseigne ton email et un mot de passe. C\'est gratuit et rapide.',
        },
        { q: 'Quels modes de paiement acceptez-vous ?', a: `Sur le site, tu paies ${paiement.phrase}. Le paiement se fait sur la page sécurisée de Shopify, en connexion chiffrée. En boutique\u00a0: carte bancaire et espèces.` },
        { q: 'Comment utiliser une carte cadeau\u00a0?', a: `Sur le site, tu taperas son code à l\u2019étape du paiement. En boutique à Coignières, présente le code en caisse. Si ton achat coûte moins que la carte, le reste te sert une prochaine fois. Ta carte est valable ${VALIDITE_CARTE}.` },
        CONNEXION_PAR_CODE
          ? {
              q: 'Je ne reçois pas mon code de connexion, que faire ?',
              a: "Vérifie l'adresse que tu as tapée et tes courriers indésirables. Toujours rien ? Demande un nouveau code, ou appelle-nous au 07 61 84 75 80.",
            }
          : { q: 'J\'ai oublié mon mot de passe, que faire ?', a: 'Clique sur "Mot de passe oublié ?" sur la page de connexion. Tu recevras un email de réinitialisation dans quelques minutes.' },
        { q: 'Comment modifier mon adresse de livraison ?', a: 'Connecte-toi à ton espace client, puis ouvre "Mes adresses".' },
      ],
    },
    {
      category: 'Retours & Remboursements',
      questions: [
        { q: 'Quel est le délai pour retourner un produit ?', a: 'Tu disposes de 14 jours à compter de la réception pour exercer ton droit de rétractation.' },
        { q: 'Comment initier un retour ?', a: `Tu as 14 jours après la réception de ta commande pour changer d'avis. Écris-nous à ${CONTACT_EMAIL} avec ton numéro de commande, ou envoie-nous le formulaire de rétractation de notre politique de retour (page Livraison & Retours). Ensuite, rapporte le produit à la boutique de Coignières, gratuitement, du lundi au samedi de 11\u00a0h à 19\u00a0h, ou renvoie-le par la poste à tes frais, dans les 14 jours qui suivent ta demande. Le produit doit être non ouvert, dans son emballage d'origine\u00a0: pour des raisons d'hygiène, on ne peut pas reprendre un produit descellé. Produit défectueux ou non conforme\u00a0: les frais de retour sont pour nous.` },
        { q: 'Quand serai-je remboursé(e) ?', a: "Sous 14 jours à compter de ta demande de rétractation, avec le même moyen de paiement que pour ta commande. Le remboursement comprend le prix des produits et les frais de livraison payés à la commande. On peut attendre d'avoir reçu le produit, ou une preuve de son envoi, avant de te rembourser." },
      ],
    },
  ]
}

// JSON-LD FAQPage : 9 questions principales, reprises MOT POUR MOT des Q/R
// affichées (cf. skill bodystart-seo-geo / references/schema-markup.md : tout ce
// qui est dans le schema doit être visible sur la page). On les référence
// directement depuis FAQ_ITEMS → identité garantie avec l'affichage.
function faqJsonLd(FAQ_ITEMS: ReturnType<typeof faqItems>) {
  const SCHEMA_FAQ = [
    FAQ_ITEMS[0].questions[0], // Délais de livraison
    FAQ_ITEMS[0].questions[1], // Livraison gratuite
    FAQ_ITEMS[0].questions[3], // Click & Collect
    FAQ_ITEMS[2].questions[1], // Modes de paiement
    FAQ_ITEMS[2].questions[2], // Carte cadeau
    FAQ_ITEMS[3].questions[0], // Délai de retour
    FAQ_ITEMS[3].questions[1], // Comment initier un retour
    FAQ_ITEMS[3].questions[2], // Quand serai-je remboursé(e)
    FAQ_ITEMS[1].questions[2], // Contrôle antidopage
  ]
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: SCHEMA_FAQ.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  }
}

export default async function FAQPage() {
  const FAQ_ITEMS = faqItems(await getMoyensPaiement())
  return (
    <div className="bg-canvas min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(FAQ_ITEMS)) }}
      />
      <div className="container py-14 md:py-20 max-w-4xl">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute hover:text-spruce -mt-3.5 mb-[26px] transition-colors group"
        >
          <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" /> Retour à l&apos;accueil
        </Link>
        <h1 className="text-[32px] md:text-[40px] text-spruce mb-4">
          Questions fréquentes
        </h1>
        <p className="text-ink-mute text-[16px] leading-[1.6] mb-12">
          Pour choisir un produit, fais le point en une minute avec{' '}
          <Link href="/conseil" className="text-spruce font-semibold underline underline-offset-4 hover:text-fresh-deep">
            notre guide conseil
          </Link>
          . Tu ne trouves pas la réponse&nbsp;?{' '}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="text-spruce font-semibold hover:underline underline-offset-4"
          >
            Contacte-nous
          </a>
        </p>

        <div className="space-y-12 md:space-y-14">
          {FAQ_ITEMS.map(({ category, questions }) => (
            <section key={category}>
              {/* Thème en H2, questions en H3 (audit SEO du 10/10/2026). */}
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-mute mb-5 flex items-center gap-3">
                <span className="w-8 h-px bg-spruce/20" aria-hidden="true" />
                {category}
              </h2>
              <div className="space-y-3">
                {questions.map(({ q, a }) => (
                  <details
                    key={q}
                    className="group bg-white rounded-2xl border border-spruce/10 px-5 md:px-6"
                  >
                    <summary className="flex items-center justify-between gap-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden py-4 md:py-5 text-[15px] font-semibold text-ink">
                      <h3 className="text-[15px] font-semibold text-ink">{q}</h3>
                      <ChevronDown className="w-4 h-4 text-spruce flex-shrink-0 transition-transform group-open:rotate-180" />
                    </summary>
                    <p className="text-[14px] text-ink-mute leading-[1.65] pb-5">{a}</p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
