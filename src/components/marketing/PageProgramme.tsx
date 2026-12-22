import type { ReactNode } from 'react'
import Link from 'next/link'

/** « 60 € », « 3 % », « 1 500 » et guillemets : jamais coupés en fin de ligne. */
export const fixe = (t: string) => t.replace(/ (?=[€%:?!;»])|(?<=«) |(?<=\d) (?=\d{3}(?!\d))/g, '\u00a0')

/** Gabarit des pages « Ta cagnotte » et « Parrainage » de la nouvelle cagnotte. */
export default function PageProgramme({
  titre,
  surtitre,
  chapeau,
  etapes,
  carte,
  children,
  action,
  titreEtapes = 'Comment ça marche',
}: {
  titre: string
  /** À qui la page s'adresse, en petit au-dessus du titre. */
  surtitre?: string
  chapeau: string
  etapes: { titre: string; texte: string }[]
  /** Bloc noir à côté du titre. */
  carte: ReactNode
  children: ReactNode
  action: { label: string; href: string }
  titreEtapes?: string
}) {
  return (
    <div className="mx-auto max-w-[1440px] pb-[clamp(44px,5vw,76px)]">
      <div className="grid gap-4 p-4 min-[901px]:grid-cols-[minmax(0,7fr)_minmax(0,6fr)]">
        <div className="flex flex-col justify-center py-[clamp(18px,3vw,48px)] min-[901px]:px-[clamp(12px,3vw,48px)]">
          {surtitre && <p className="mb-3 font-[650]">{surtitre}</p>}
          <h1 className="text-balance text-[clamp(38px,5.4vw,76px)]">{fixe(titre)}</h1>
          <p className="mt-5 max-w-[50ch] text-[18px]">{fixe(chapeau)}</p>
          <Link href={action.href} className="bouton mt-7 self-start max-[480px]:w-full">
            {action.label}
          </Link>
        </div>
        <div className="flex flex-col justify-center rounded-bloc bg-ink p-[clamp(22px,3.4vw,52px)] text-white">{carte}</div>
      </div>
      <section aria-labelledby="titre-etapes" className="pleine-largeur py-[clamp(30px,4vw,60px)]">
        <h2 id="titre-etapes" className="mb-6 text-[clamp(27px,3vw,42px)]">
          {titreEtapes}
        </h2>
        <ol className={`grid gap-x-8 gap-y-6 min-[701px]:grid-cols-2 ${etapes.length === 3 ? 'min-[1061px]:grid-cols-3' : 'min-[1061px]:grid-cols-4'}`}>
          {etapes.map((e) => (
            <li key={e.titre} className="border-t border-ink pt-4">
              <h3 className="mb-1.5 font-sans text-[18px] font-[650]">{e.titre}</h3>
              <p className="text-ink-mute">{fixe(e.texte)}</p>
            </li>
          ))}
        </ol>
      </section>
      {children}
    </div>
  )
}

export const Chiffres = ({ lignes }: { lignes: [string, string][] }) => (
  <dl className="grid gap-2">
    {lignes.map(([chiffre, texte]) => (
      <div key={texte} className="flex items-baseline justify-between gap-5 border-b border-white/15 py-3.5 last:border-b-0">
        <dt className="order-2 text-right text-[16px] text-[#dedcd7]">{fixe(texte)}</dt>
        <dd className="whitespace-nowrap text-[clamp(34px,4.2vw,58px)] font-bold leading-none tracking-[-0.02em] [font-stretch:78%]">{fixe(chiffre)}</dd>
      </div>
    ))}
  </dl>
)
