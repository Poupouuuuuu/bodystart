import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import PageProgramme, { Chiffres, fixe } from '@/components/marketing/PageProgramme'
import DemandeCode from '@/components/partenaires/DemandeCode'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import { buildPageMetadata } from '@/lib/seo'

export const revalidate = 3600

// Fermée, la page répond 404 : son titre ne doit rien annoncer non plus.
export const generateMetadata = (): Metadata =>
  PARTENAIRES_OUVERTS
    ? buildPageMetadata({
        path: '/partenaires',
        title: 'Coachs, clubs, salles, créateurs : ton code partenaire',
        description: 'Ta communauté a 5 % de remise à chaque achat avec ton code, en boutique à Coignières et sur le site. Toi, tu gagnes 5 à 10 % dans ta cagnotte.',
      })
    : {}

const REGLES: [string, string][] = [
  ['Ce que tu gagnes', "Un pourcentage de ce que paient les personnes qui utilisent ton code. Il s'ajoute à ta cagnotte et s'utilise par bons de 5, 10 ou 20 €, en boutique et sur le site. C'est un revenu : pense à le déclarer."],
  ['Ce qui compte', 'Tous les produits, en ligne et au comptoir. La livraison, les cartes cadeaux et tes propres achats ne comptent pas. Un achat remboursé est retiré.'],
  ['Combien de temps', "Ta commission reste valable jusqu'au 31 décembre de l'année suivante."],
  ['Les autres codes', 'Ton code ne se cumule pas avec un autre code de réduction ni avec un bon de cagnotte. Les cadeaux offerts dès 60 et 100 € restent offerts.'],
  ['Ta communauté gagne aussi', "Un achat fait avec ton code crédite quand même la cagnotte de ton client, s'il donne son numéro."],
  ['Si ton taux change', 'Le nouveau taux s’applique dès que tu passes le seuil. Tu le gardes tant que tes 3 derniers mois restent au-dessus.'],
  ['Quand tu en parles', "Tu écris « Collaboration commerciale avec BodyStart Nutrition » sur chaque story et chaque post, dès le début. C'est la loi. Pas de promesse de santé ni de résultat chiffré : on te donne la liste des phrases permises."],
  ['Pas de quota', 'Aucun minimum de ventes ni de publications. Sans vente pendant 6 mois, on met le code en pause et on te prévient. Tu arrêtes quand tu veux, ta commission gagnée reste valable.'],
]

// Textes de Digital, validés par l'utilisateur (22/12/2026).
export default function PagePartenaires() {
  if (!PARTENAIRES_OUVERTS) notFound()
  return (
    <PageProgramme
      titre="Fais gagner ta communauté, et gagne avec elle"
      surtitre="Coachs, clubs, salles et créateurs"
      chapeau="Ta communauté a −5 % à chaque achat avec ton code, en boutique à Coignières et sur le site. Toi, tu gagnes 5 à 10 % de ce qu'elle achète, directement dans ta cagnotte BodyStart."
      action={{ label: 'Demander mon code', href: '#demande' }}
      titreEtapes="Comment ça se passe"
      carte={
        <>
          <h2 className="mb-2 text-balance text-[clamp(21px,2.2vw,28px)] text-white">Ta commission grimpe avec tes ventes des 3 derniers mois</h2>
          <Chiffres
            lignes={[
              ['5 %', 'dès la première vente'],
              ['7 %', "dès 600 € d'achats avec ton code sur 3 mois"],
              ['10 %', 'dès 1\u202f500 €'],
            ]}
          />
          <p className="mt-4 text-[#dedcd7]">{fixe('Exemple : ta communauté achète pour 1 000 € en 3 mois, tu reçois environ 58 € dans ta cagnotte.')}</p>
        </>
      }
      etapes={[
        { titre: 'Tu demandes ton code', texte: 'Le formulaire est en bas de cette page. On te répond par e-mail.' },
        { titre: "Tu acceptes l'accord", texte: "Tu te connectes à ton espace client et tu acceptes l'accord de partenariat (une page). Ton code s'active juste après." },
        { titre: 'Ta communauté en profite', texte: 'Elle donne ton code en caisse ou le tape sur le site : −5 % à chaque achat.' },
        { titre: 'Ta commission arrive', texte: 'Dans ta cagnotte, à chaque vente. Tes ventes et ton solde sont dans ton espace client, à jour à chaque achat.' },
      ]}
    >
      <section aria-labelledby="titre-regles" className="pleine-largeur">
        <h2 id="titre-regles" className="mb-2 text-[clamp(27px,3vw,42px)]">
          Les règles du jeu
        </h2>
        <p className="mb-5 text-ink-mute">Les mêmes pour tous les nouveaux partenaires.</p>
        <dl className="grid gap-x-[clamp(24px,4vw,64px)] border-t border-ligne min-[901px]:grid-cols-2">
          {REGLES.map(([t, d]) => (
            <div key={t} className="border-b border-ligne py-4">
              <dt className="mb-1 font-[650]">{t}</dt>
              <dd className="max-w-[62ch] text-ink-mute">{fixe(d)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section id="demande" aria-labelledby="titre-demande" className="bloc bloc-dedans mt-[clamp(36px,4.4vw,68px)] scroll-mt-24 bg-sage py-[clamp(24px,3vw,44px)]">
        <h2 id="titre-demande" className="mb-5 text-[clamp(27px,3vw,42px)]">
          Demande ton code
        </h2>
        <DemandeCode />
      </section>
    </PageProgramme>
  )
}
