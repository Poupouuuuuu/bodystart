'use client'

import { useState } from 'react'
import { fixe } from '@/components/marketing/PageProgramme'
import Image from '@/components/ui/Image'
import { enregistrer } from '@/lib/partenaires/image-kit'
import { A_DIRE, A_EVITER, avecCode, CADRE, MENTION, POSTS, STORIES, type Visuel } from '@/lib/partenaires/kit'
import { toast } from '@/lib/toast'

const LIEN = 'min-h-[44px] flex-shrink-0 font-semibold underline underline-offset-[3px]'
const pct = (n: number, sur: number) => `${(n / sur) * 100}%`

function copier(texte: string) {
  navigator.clipboard.writeText(texte).then(
    () => toast.success('Texte copié'),
    () => toast.error('Copie impossible')
  )
}

function Carte({ visuel: v, code }: { visuel: Visuel; code: string }) {
  const [envoi, setEnvoi] = useState(false)
  const texte = avecCode(v.texte, code)
  return (
    <li className="flex w-[240px] flex-shrink-0 snap-start flex-col rounded-carte border border-contour bg-white p-3">
      <div className="relative overflow-hidden rounded-bouton [container-type:inline-size]">
        <Image src={v.image} alt={v.alt} width={1080} height={v.ligne ? 1920 : 1350} sizes="216px" className="h-auto w-full" />
        {v.ligne && (
          <span
            aria-hidden="true"
            className="absolute whitespace-nowrap font-extrabold leading-none text-ink [font-stretch:75%]"
            style={{
              left: pct(CADRE.gauche, CADRE.largeur),
              bottom: pct(CADRE.hauteur - v.ligne - 10, CADRE.hauteur),
              fontSize: `${Math.min(CADRE.taille, (CADRE.place / code.length) * 1.7) / (CADRE.largeur / 100)}cqw`,
            }}
          >
            {code}
          </span>
        )}
      </div>
      <h4 className="mb-1 mt-3 font-sans text-[16px] font-[650]">{fixe(v.titre)}</h4>
      <p className="mb-3 line-clamp-4 text-[14.5px] text-ink-mute">{fixe(texte)}</p>
      <div className="mt-auto flex flex-col gap-1">
        <button
          type="button"
          disabled={envoi}
          onClick={() => {
            setEnvoi(true)
            enregistrer(v, code)
              .catch(() => toast.error("L'image n'a pas pu être préparée. Réessaie."))
              .finally(() => setEnvoi(false))
          }}
          className="bouton w-full"
        >
          {envoi ? 'Un instant…' : "Enregistrer l'image"}
        </button>
        <button type="button" onClick={() => copier(texte)} className={LIEN}>
          Copier le texte
        </button>
      </div>
    </li>
  )
}

/** Images prêtes avec le code du partenaire, textes à copier, ce qu'il peut dire et ce qu'il évite. */
export default function KitPartenaire({ code }: { code: string }) {
  return (
    <section aria-labelledby="titre-kit" className="mt-[clamp(36px,4vw,60px)]">
      <h2 id="titre-kit" className="mb-3 text-[clamp(25px,2.7vw,36px)]">
        Ton kit
      </h2>
      <p className="max-w-[60ch] font-[650]">Dans chaque contenu qui parle de nous, dès le début : «&nbsp;{MENTION}&nbsp;». C&apos;est la loi. La mention est déjà sur chaque image et dans chaque texte.</p>
      {([['Stories', 'Ton code est déjà écrit dessus.', STORIES], ['Posts', 'Ton code est dans le texte à copier.', POSTS]] as const).map(([titre, detail, visuels]) => (
        <div key={titre} className="mt-7">
          <h3 className="font-sans text-[20px] font-[650]">{titre}</h3>
          <p className="mb-3 text-ink-mute">{detail}</p>
          <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-3">
            {visuels.map((v) => (
              <Carte key={v.image} visuel={v} code={code} />
            ))}
          </ul>
        </div>
      ))}
      <div className="mt-7 grid gap-x-[clamp(24px,4vw,64px)] gap-y-8 min-[901px]:grid-cols-2">
        <div>
          <h3 className="mb-2 font-sans text-[20px] font-[650]">Tu peux dire</h3>
          <ul className="divide-y divide-ligne border-t border-ligne">
            {A_DIRE.map((t) => {
              const [phrase, condition] = avecCode(t, code).split(' (seulement')
              return (
                <li key={t} className="flex items-center justify-between gap-4 py-1.5">
                  <span>
                    {fixe(phrase)}
                    {condition && <span className="block text-[14.5px] text-ink-mute">Seulement{fixe(condition).replace(')', '')}.</span>}
                  </span>
                  <button type="button" onClick={() => copier(phrase)} aria-label={`Copier : ${phrase}`} className={LIEN}>
                    Copier
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 font-sans text-[20px] font-[650]">Tu évites</h3>
          <dl className="divide-y divide-ligne border-t border-ligne">
            {A_EVITER.map(([quoi, pourquoi]) => (
              <div key={quoi} className="py-3">
                <dt className="font-[650]">{fixe(quoi)}</dt>
                <dd className="text-ink-mute">{fixe(pourquoi)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  )
}
