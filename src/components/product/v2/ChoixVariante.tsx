'use client'

/**
 * Parfums et formats de la fiche (style 2027, règles de l'utilisateur du
 * 22/12/2026, communes avec la carte : lib/choix-carte).
 *
 * - Parfum : carré de couleur + nom, toujours écrit. Un parfum épuisé est barré
 *   mais reste cliquable : c'est là qu'on demande l'alerte de retour, et une
 *   ligne le dit (0 inscription du 15/10 au 24/12/2026 : rien ne l'indiquait).
 * - Format : son prix ; « Dispo en Chocolat » si ce parfum ne l'a plus (l'appui
 *   change de parfum) ; « Épuisé » seulement si aucun parfum ne l'a.
 * - Survol d'un format à la souris : sa photo (onSurvol).
 */
import { formatPrice, cn } from '@/lib/utils'
import { formatsVusDe, gidVariante, parfumEnStock, varianteOuverte, type ChoixCarte, type FormatCarte } from '@/lib/choix-carte'
import { fondParfum } from '@/lib/couleurs-parfums'
import { formatPoids } from '@/lib/typo'
import type { ShopifyProductVariant } from '@/lib/shopify/types'

interface Props {
  choix: ChoixCarte
  /** gid de la variante choisie. */
  varianteId: string
  /** Nom de la 2e option quand ce n'est pas un format (« Montant »). */
  libelleFormat?: string
  /** Carte cadeau : le montant est déjà le prix. */
  sansPrix?: boolean
  /** Prix au kilo d'une variante (gid), calculé par le serveur. */
  auKilo?: (gid: string) => string | null | undefined
  onVariante: (gid: string) => void
  onSurvol: (gid: string | null) => void
}

export default function ChoixVariante({ choix, varianteId, libelleFormat, sansPrix = false, auKilo, onVariante, onSurvol }: Props) {
  const actuelle = choix.variantes.find((v) => gidVariante(v[0]) === varianteId) ?? choix.variantes[0]
  const [, parfum, format] = actuelle
  const parfums = choix.parfums ?? []
  const formats = formatsVusDe(choix, parfum)
  // Tailles d'un t-shirt : le même prix répété n'apprend rien.
  const memePrix = choix.axe !== undefined && new Set(choix.variantes.map((v) => v[3])).size === 1
  const titreFormat = libelleFormat ?? (choix.axe === 'couleur' ? 'Couleur' : choix.axe === 'taille' ? 'Taille' : 'Format')

  function choisirParfum(p: number) {
    if (p === parfum) return
    // Le format choisi est gardé s'il est en stock dans ce parfum, sinon le plus petit en stock.
    const meme = choix.variantes.find((v) => v[1] === p && v[2] === format && v[4] === 1)
    const id = meme?.[0] ?? varianteOuverte(choix, p)
    if (id) onVariante(gidVariante(id))
  }

  /** gid que ce bouton choisit ; null : cette combinaison n'existe pas. */
  function cible(f: FormatCarte, rang: number): string | null {
    if (f.etat === 'ailleurs') {
      const v = choix.variantes.find((x) => x[1] === f.parfum && x[2] === rang)
      return v ? gidVariante(v[0]) : null
    }
    return f.id ?? null
  }

  return (
    <>
      {parfums.length > 0 && (
        <div className="mt-6">
          <p className="mb-2.5 text-[15px] leading-tight">
            Parfum <strong className="font-[650]">{parfums[parfum]}</strong>
          </p>
          {parfums.length > 1 && (
            <div role="group" aria-label="Parfum" className="flex flex-wrap gap-1.5">
              {parfums.map((nom, p) => {
                const dispo = parfumEnStock(choix, p)
                return (
                  <button
                    key={nom}
                    type="button"
                    aria-pressed={p === parfum}
                    aria-label={dispo ? nom : `${nom}, épuisé`}
                    onClick={() => choisirParfum(p)}
                    className={cn(
                      'inline-flex min-h-[44px] items-center gap-2.5 rounded-bouton border bg-white py-1.5 pl-2.5 pr-3.5 text-left text-[15px] leading-tight transition-colors',
                      p === parfum ? 'border-ink shadow-[inset_0_0_0_1px_rgb(var(--color-ink))]' : 'border-contour hover:border-ink',
                      !dispo && 'text-ink-mute'
                    )}
                  >
                    <i
                      aria-hidden="true"
                      className={cn('block h-[22px] w-[22px] shrink-0 rounded-pastille shadow-[inset_0_0_0_1px_rgb(var(--color-ombre)/0.17)]', !dispo && 'opacity-40')}
                      style={{ background: fondParfum(nom) }}
                    />
                    <span className={cn(!dispo && 'line-through')}>{nom}</span>
                  </button>
                )
              })}
            </div>
          )}
          {/* Le parfum choisi est épuisé : le formulaire est déjà affiché dessous. */}
          {parfums.some((_, p) => !parfumEnStock(choix, p)) && parfumEnStock(choix, parfum) && (
            <p className="mt-2.5 text-[14px] leading-snug text-ink-mute">
              Parfum épuisé&nbsp;? Choisis-le, on te prévient s&apos;il revient.
            </p>
          )}
        </div>
      )}

      {choix.formats.length > 1 && (
        <div className="mt-6">
          <p className="mb-2.5 text-[15px] leading-tight">
            {titreFormat} <strong className="font-[650]">{choix.formats[format]}</strong>
          </p>
          <div role="group" aria-label={titreFormat} className="grid grid-cols-[repeat(auto-fit,minmax(104px,1fr))] gap-1.5">
            {formats.map((f, rang) => {
              const gid = cible(f, rang)
              const ailleurs = f.etat === 'ailleurs' && f.parfum !== undefined ? parfums[f.parfum] : null
              const presse = rang === format
              const prix = f.prix && !sansPrix && !memePrix ? formatPrice(f.prix) : null
              const detail = ailleurs ? `Dispo en ${ailleurs}` : f.etat === 'epuise' ? 'Épuisé' : prix
              return (
                <button
                  key={f.libelle}
                  type="button"
                  aria-pressed={presse}
                  disabled={!gid}
                  aria-label={
                    ailleurs
                      ? `${f.libelle}, disponible en ${ailleurs}. Changer de parfum`
                      : f.etat === 'epuise'
                        ? `${f.libelle}, épuisé`
                        : undefined
                  }
                  onClick={() => gid && gid !== varianteId && onVariante(gid)}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && gid && onSurvol(gid)}
                  onPointerLeave={() => onSurvol(null)}
                  className={cn(
                    'flex min-h-[60px] flex-col items-start justify-center gap-0.5 rounded-bouton border px-3 py-2 text-left text-[16px] font-[650] leading-tight transition-colors',
                    presse ? 'border-ink shadow-[inset_0_0_0_1px_rgb(var(--color-ink))]' : 'border-contour enabled:hover:border-ink',
                    f.etat === 'epuise' ? 'fiche-epuise text-ink-mute' : 'bg-white'
                  )}
                >
                  {f.libelle}
                  {detail && (
                    <span className={cn('text-[14px] font-normal', f.etat === 'stock' ? 'text-ink' : 'text-ink-mute')}>
                      {/* Lu « 2,25 kg 89,90 € » : l'espace sépare les deux lignes. */}{' '}
                      {detail}
                    </span>
                  )}
                  {f.etat === 'stock' && f.id && auKilo?.(f.id) && (
                    <span className="text-[13px] font-normal text-ink-mute"> {auKilo(f.id)}</span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </>
  )
}

/**
 * Repli : options que lib/choix-carte ne lit pas (deux options sans parfum, plus
 * de deux options). Une rangée par option qui a plusieurs valeurs.
 */
export function ChoixOptions({
  variantes,
  selection,
  onVariante,
}: {
  variantes: ShopifyProductVariant[]
  selection: ShopifyProductVariant
  onVariante: (gid: string) => void
}) {
  const valeur = (v: ShopifyProductVariant, nom: string) => v.selectedOptions?.find((o) => o.name === nom)?.value
  const noms = (selection.selectedOptions ?? []).map((o) => o.name)
  const axes = noms
    .map((nom) => ({ nom, valeurs: [...new Set(variantes.map((v) => valeur(v, nom)).filter((x): x is string => !!x))] }))
    .filter((a) => a.valeurs.length > 1)

  /** Variante de cette valeur : mêmes autres options si elle existe, sinon la première en stock. */
  function trouver(nom: string, x: string) {
    const avec = variantes.filter((v) => valeur(v, nom) === x)
    return (
      avec.find((v) => noms.every((n) => n === nom || valeur(v, n) === valeur(selection, n))) ??
      avec.find((v) => v.availableForSale) ??
      avec[0]
    )
  }

  return axes.map(({ nom, valeurs }) => (
    <div key={nom} className="mt-6">
      <p className="mb-2.5 text-[15px] leading-tight">
        {nom} <strong className="font-[650]">{formatPoids(valeur(selection, nom) ?? '')}</strong>
      </p>
      <div role="group" aria-label={nom} className="flex flex-wrap gap-1.5">
        {valeurs.map((x) => {
          const dispo = variantes.some((v) => valeur(v, nom) === x && v.availableForSale)
          const presse = valeur(selection, nom) === x
          return (
            <button
              key={x}
              type="button"
              aria-pressed={presse}
              aria-label={dispo ? undefined : `${formatPoids(x)}, épuisé`}
              onClick={() => onVariante(trouver(nom, x).id)}
              className={cn(
                'min-h-[44px] rounded-bouton border px-3.5 py-1.5 text-[15px] font-[650] leading-tight transition-colors',
                presse ? 'border-ink shadow-[inset_0_0_0_1px_rgb(var(--color-ink))]' : 'border-contour hover:border-ink',
                !dispo && 'text-ink-mute line-through'
              )}
            >
              {formatPoids(x)}
            </button>
          )
        })}
      </div>
    </div>
  ))
}
