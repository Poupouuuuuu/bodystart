import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import PageProgramme, { Chiffres } from '@/components/marketing/PageProgramme'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { buildPageMetadata } from '@/lib/seo'

export const revalidate = 3600

// Fermée, la page répond 404 : son titre ne doit rien annoncer non plus.
export const generateMetadata = (): Metadata =>
  CAGNOTTE_OUVERTE
    ? buildPageMetadata({
        path: '/cagnotte',
        title: 'Ta cagnotte BodyStart : 3 % de chaque achat te reviennent',
        description: 'En boutique à Coignières comme sur le site, 3 % de tes achats vont dans ta cagnotte, puis 4 % dès 300 € et 5 % dès 600 € dans l’année.',
      })
    : {}

// Textes de Digital, relus par Gestion (22/12/2026), article 13 des CGV.
export default function PageCagnotte() {
  if (!CAGNOTTE_OUVERTE) notFound()
  return (
    <PageProgramme
      titre="Ta cagnotte BodyStart"
      chapeau="À chaque achat, une partie te revient. Donne ton numéro en caisse ou connecte-toi sur le site : on s'occupe du reste."
      action={{ label: 'Voir ma cagnotte', href: '/account' }}
      carte={
        <Chiffres
          lignes={[
            ['3 %', 'de chaque achat, dès le premier'],
            ['4 %', "dès 300 € d'achats dans l'année"],
            ['5 %', "dès 600 € d'achats dans l'année"],
          ]}
        />
      }
      etapes={[
        { titre: 'Tu achètes, tu cumules', texte: '3 % de chaque achat vont dans ta cagnotte, en boutique comme sur le site. Tous les produits comptent, packs compris.' },
        { titre: 'Plus tu viens, plus tu gagnes', texte: "Tout le monde démarre à 3 %. Tu passes à 4 % dès 300 € d'achats dans l'année, puis à 5 % dès 600 €, à partir de ton achat suivant." },
        { titre: 'Tu l’utilises par bons', texte: "5, 10 ou 20 €, jusqu'à la moitié de ton panier. Bon de 5 € dès 10 € d'achat, de 10 € dès 20 €, de 20 € dès 40 €. Un bon par achat." },
        { titre: '3 € offerts pour commencer', texte: 'Ton premier achat avec ton numéro te rapporte 3 € en plus.' },
      ]}
    >
      <section className="bloc bloc-dedans bg-sage py-[clamp(24px,3vw,44px)]">
        <h2 className="mb-3 text-[clamp(25px,2.7vw,36px)]">Un exemple</h2>
        <p className="max-w-[62ch] text-[18px]">
          Ton premier pot de whey à 60&nbsp;€ te rapporte 1,80&nbsp;€, plus 3&nbsp;€ de bienvenue. Au deuxième pot, tu as 6,60&nbsp;€ : ton premier bon de
          5&nbsp;€ t&apos;attend.
        </p>
      </section>
      <section className="pleine-largeur pt-[clamp(36px,4.4vw,68px)]">
        <h2 className="mb-5 text-[clamp(27px,3vw,42px)]">Bon à savoir</h2>
        <ul className="max-w-[70ch] divide-y divide-ligne border-y border-ligne">
          {[
            "Ta cagnotte gagnée jusqu'au 30 novembre est à utiliser avant le 31 décembre. Celle de décembre passe à l'année suivante.",
            'Pas de bon en même temps qu’un code de réduction en pourcentage. Les cadeaux offerts selon le montant de ton panier, eux, restent valables avec un bon.',
            'Les frais de livraison et les cartes cadeaux ne rapportent pas de cagnotte.',
            "Un achat remboursé reprend la cagnotte qu'il t'avait rapportée. Si tu avais payé une partie avec un bon, on te rend ce bon.",
          ].map((t) => (
            <li key={t} className="py-4">
              {t}
            </li>
          ))}
        </ul>
        <p className="mt-5 flex flex-wrap gap-x-6">
          <Link href="/cgv" className="inline-flex min-h-[44px] items-center underline underline-offset-[3px]">
            Règlement complet
          </Link>
          <Link href="/parrainage" className="inline-flex min-h-[44px] items-center underline underline-offset-[3px]">
            Parrainer un pote
          </Link>
        </p>
      </section>
    </PageProgramme>
  )
}
