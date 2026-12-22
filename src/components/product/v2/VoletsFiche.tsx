import type { ReactNode } from 'react'
import type { ShopifyMetafield } from '@/lib/shopify/types'
import { lireTableau } from '@/lib/dose-fiche'
import { separerModeEmploi } from '@/lib/sections-description'

/**
 * Volets de la fiche (style 2027) : description, mode d'emploi, valeurs
 * nutritionnelles, ingrédients et allergènes. Les textes sont ceux de Shopify,
 * sans réécriture. <details> natif : tout est dans le HTML et s'ouvre sans JS ;
 * un volet sans contenu n'existe pas.
 */
interface Props {
  descriptionHtml?: string
  description?: string
  metafields?: ShopifyMetafield[] | null
  /** Pack, carte cadeau : pas de valeurs nutritionnelles propres. */
  sansValeurs?: boolean
}

const TEXTE =
  'max-w-[68ch] break-words leading-[1.6] [&_p]:mb-3 [&_p:last-child]:mb-0 [&_h3]:mb-1.5 [&_h3]:mt-5 [&_h3]:font-sans [&_h3]:text-[17px] [&_h3]:font-[650] [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-1 [&_a]:underline [&_a]:underline-offset-[3px] [&_strong]:font-[650] [&_img]:h-auto [&_img]:max-w-full'

function Volet({ titre, ouvert, children }: { titre: string; ouvert?: boolean; children: ReactNode }) {
  return (
    <details open={ouvert} className="volet-fiche border-b border-ligne">
      <summary>
        <h2 className="font-sans text-[18px] font-[650] normal-case leading-snug tracking-normal [font-stretch:100%]">{titre}</h2>
      </summary>
      <div className="pb-6">{children}</div>
    </details>
  )
}

/**
 * Certaines descriptions Shopify sont collées avec un espace insécable entre
 * CHAQUE mot : la ligne ne se coupe plus et déborde sur téléphone.
 */
const html = (source: string) => ({ __html: source.replace(/&nbsp;/gi, ' ').replace(/\u00a0/g, ' ') })

export default function VoletsFiche({ descriptionHtml, description, metafields, sansValeurs = false }: Props) {
  const champ = (cle: string) => metafields?.find((m) => m?.key === cle)?.value?.trim() || null
  const { description: texte, modeEmploi } = separerModeEmploi(
    descriptionHtml || (description ? `<p>${description}</p>` : '')
  )
  const tableau = sansValeurs ? null : lireTableau(champ('valeurs_nutritionnelles'))
  const composition = champ('composition')
  const allergenes = champ('allergenes')

  return (
    <div className="pb-2 pl-[var(--marge-gauche)] pr-[var(--marge-droite)] pt-[clamp(20px,3vw,40px)] min-[901px]:pr-[clamp(0px,3vw,48px)]">
      {texte && (
        <Volet titre="Description" ouvert>
          <div className={TEXTE} dangerouslySetInnerHTML={html(texte)} />
        </Volet>
      )}
      {modeEmploi && (
        <Volet titre="Mode d'emploi" ouvert={!texte}>
          <div className={TEXTE} dangerouslySetInnerHTML={html(modeEmploi)} />
        </Volet>
      )}
      {tableau && (
        <Volet titre="Valeurs nutritionnelles">
          {/* tabIndex : un tableau plus large que l'écran défile aussi au clavier. */}
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tableau des valeurs nutritionnelles">
            <table className="w-full border-collapse text-[15px] tabular-nums">
              <thead>
                <tr>
                  {tableau.entetes.map((e, i) => (
                    <th key={i} scope="col" className={`pb-2 align-bottom font-[650] ${i ? 'pl-3 text-right' : 'pr-3 text-left'}`}>
                      {e}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tableau.lignes.map((l, n) => (
                  <tr key={n} className="border-t border-ligne align-top">
                    {l.cellules.map((c, i) => (
                      <td
                        key={i}
                        className={`py-[9px] ${i ? 'pl-3 text-right' : `pr-3 ${l.detail ? 'pl-4' : ''}`} ${l.detail ? 'text-ink-mute' : ''}`}
                      >
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {tableau.notes.map((note, i) => (
            <p key={i} className="mt-3 text-[14px] text-ink-mute">
              {note}
            </p>
          ))}
          <p className="mt-3 text-[14px] text-ink-mute">
            Valeurs indicatives pour la portion indiquée, susceptibles de légères variations selon la saveur.
          </p>
        </Volet>
      )}
      {(composition || allergenes) && (
        <Volet titre="Ingrédients et allergènes">
          <div className={TEXTE}>
            {composition && <p className="whitespace-pre-line">{composition}</p>}
            {allergenes && (
              <p>
                <strong>Allergènes&nbsp;:</strong> {allergenes}
              </p>
            )}
          </div>
        </Volet>
      )}
    </div>
  )
}
