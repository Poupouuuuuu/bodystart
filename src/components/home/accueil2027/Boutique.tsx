import Link from 'next/link'
import Image from '@/components/ui/Image'
import { horairesFetesActifs } from '@/lib/fermetures'
import { GOOGLE_DIRECTIONS_URL } from '@/lib/store-info'

const INFOS = [
  { terme: 'Adresse', texte: '8 rue du Pont des Landes, 78310 Coignières' },
  { terme: 'Horaires', texte: 'Du lundi au samedi, 11\u00a0h à 19\u00a0h' },
  { terme: 'Téléphone', texte: '07 61 84 75 80', lien: 'tel:+33761847580' },
  { terme: 'Retrait', texte: 'Gratuit et immédiat si c\u2019est en stock' },
]

export default function Boutique() {
  const fetes = horairesFetesActifs(new Date())
  return (
    <section aria-labelledby="titre-boutique" className="mt-[3px] grid min-[761px]:grid-cols-[7fr_5fr]">
      <div className="relative min-h-[320px] max-[760px]:aspect-square max-[760px]:max-h-[420px] min-[761px]:max-h-[640px] min-[761px]:min-h-[560px]">
        <Image
          src="/accueil/devanture-soir.webp"
          alt="Devanture de la boutique BodyStart Nutrition à Coignières, le soir, enseigne et vitrine allumées"
          fill
          sizes="(max-width: 760px) 100vw, 58vw"
          className="object-cover object-[50%_22%]"
        />
      </div>
      <div className="self-center py-[clamp(32px,5vw,80px)] pl-[var(--marge-gauche)] pr-[var(--marge-droite)] min-[761px]:pl-[clamp(16px,4vw,64px)]">
        <h2 id="titre-boutique" className="text-[clamp(30px,3.6vw,46px)]">
          Passe à la boutique
        </h2>
        <dl className="mb-6 mt-[22px]">
          {INFOS.map((i) => (
            <div key={i.terme} className="grid grid-cols-[104px_1fr] gap-3 border-t border-ligne py-[11px]">
              <dt className="text-ink-mute">{i.terme}</dt>
              <dd className="font-medium">
                {i.lien ? (
                  <a href={i.lien} className="-my-[10px] inline-flex min-h-[44px] items-center underline-offset-[3px] hover:underline">
                    {i.texte}
                  </a>
                ) : (
                  i.texte
                )}
                {i.terme === 'Horaires' && fetes && (
                  <Link
                    href="/stores#horaires-fetes"
                    className="flex min-h-[44px] items-center underline underline-offset-[3px]"
                  >
                    Horaires des fêtes
                  </Link>
                )}
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <a href={GOOGLE_DIRECTIONS_URL} target="_blank" rel="noopener noreferrer" className="bouton">
            Itinéraire
          </a>
          <Link href="/stores" className="inline-flex min-h-[44px] items-center font-medium underline underline-offset-[3px]">
            Voir la boutique
          </Link>
        </div>
      </div>
    </section>
  )
}
