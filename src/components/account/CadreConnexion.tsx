import type { ReactNode } from 'react'
import Image from '@/components/ui/Image'

/** Connexion et inscription : la boutique d'un côté, le formulaire de l'autre. */
export default function CadreConnexion({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-[1440px] gap-4 p-4 min-[901px]:min-h-[660px] min-[901px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <div className="relative flex min-h-[230px] items-end overflow-hidden rounded-bloc bg-ink p-[clamp(22px,3vw,44px)] text-white">
        <Image
          src="/assets/interieur.webp"
          alt=""
          fill
          priority
          fetchPriority="high"
          sizes="(max-width: 900px) 100vw, 58vw"
          className="object-cover object-[50%_38%]"
        />
        <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/10" />
        <div className="relative">
          <h1 className="text-[clamp(36px,5vw,68px)]">
            Ton compte,
            <br />
            ta cagnotte.
          </h1>
          <p className="mt-3 max-w-[34ch] text-[17px] min-[901px]:text-[19px]">Tes commandes, tes adresses et ta cagnotte au même endroit.</p>
        </div>
      </div>
      <div className="flex flex-col justify-center py-4 min-[901px]:px-[clamp(20px,4vw,64px)] min-[901px]:py-10">
        <h2 className="mb-5 text-[clamp(27px,2.7vw,36px)]">{titre}</h2>
        {children}
      </div>
    </div>
  )
}

/** Champs de ces pages. */
export const CHAMP_COMPTE =
  'h-[54px] w-full rounded-bouton border border-ink-mute bg-white px-4 text-[17px] text-ink transition-colors placeholder:text-ink-mute focus:border-ink focus:outline-none focus:ring-1 focus:ring-ink'
export const LIBELLE_COMPTE = 'mb-2 block text-[15px] font-semibold'
