'use client'

import { useEffect, useRef, useState, type InputHTMLAttributes, type KeyboardEvent } from 'react'
import { MapPin } from 'lucide-react'

export interface AdresseProposee {
  /** Numéro et rue. */
  rue: string
  codePostal: string
  ville: string
}

/** « 8 », « 12 bis », « 4B » en tête de saisie. */
const NUMERO = /^\d{1,4}(?:\s?(?:bis|ter|quater|[a-d]))?(?=\s)/i
/** À partir de trois lettres ou chiffres : le service refuse moins. */
const ASSEZ = /^[\p{L}\p{N}].{2,}/u

type Trouvee = { properties: { type?: string; name: string; postcode?: string; city?: string } }

/**
 * Propositions du service public d'adresses (IGN) : gratuit, sans clé. Son domaine
 * doit rester autorisé dans next.config.js (connect-src), sinon rien ne s'affiche.
 * Numéro inconnu du service : il ne rend que la rue, le numéro tapé est gardé.
 */
async function chercher(saisie: string, signal: AbortSignal): Promise<AdresseProposee[]> {
  const res = await fetch(`https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(saisie.slice(0, 200))}&limit=5`, { signal })
  if (!res.ok) return []
  const { features = [] } = (await res.json()) as { features?: Trouvee[] }
  const numero = NUMERO.exec(saisie)?.[0]
  return features
    .map((f) => f.properties)
    .filter((p) => p.type !== 'municipality' && p.postcode && p.city)
    .map((p) => ({ rue: numero && p.type !== 'housenumber' ? `${numero} ${p.name}` : p.name, codePostal: p.postcode!, ville: p.city! }))
}

/**
 * Champ d'adresse avec une liste de propositions : un appui remplit tout. Si le
 * service ne répond pas, c'est un champ normal, à remplir à la main.
 */
export default function ChampAdresse({
  id,
  value,
  onSaisie,
  onChoix,
  ...champ
}: {
  id: string
  value: string
  onSaisie: (texte: string) => void
  onChoix: (adresse: AdresseProposee) => void
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'value' | 'onChange'>) {
  const [propositions, setPropositions] = useState<AdresseProposee[]>([])
  const [active, setActive] = useState(-1)
  const cadre = useRef<HTMLDivElement>(null)
  const saisie = useRef<HTMLInputElement>(null)
  const enCours = useRef<{ minuteur?: ReturnType<typeof setTimeout>; appel?: AbortController }>({})
  const ouverte = propositions.length > 0

  /** Ferme la liste et oublie la recherche en route : elle ne se rouvre pas après le choix. */
  const fermer = () => {
    clearTimeout(enCours.current.minuteur)
    enCours.current.appel?.abort()
    setPropositions([])
    setActive(-1)
  }
  useEffect(() => {
    const e = enCours.current
    return () => {
      clearTimeout(e.minuteur)
      e.appel?.abort()
    }
  }, [])

  // Clavier du téléphone ouvert : la liste passerait dessous, le champ remonte.
  useEffect(() => {
    const vue = window.visualViewport
    if (ouverte && cadre.current && vue && cadre.current.getBoundingClientRect().top + 330 > vue.offsetTop + vue.height) {
      cadre.current.scrollIntoView({ block: 'start', behavior: 'smooth' })
    }
  }, [ouverte])

  const taper = (texte: string) => {
    onSaisie(texte)
    clearTimeout(enCours.current.minuteur)
    enCours.current.appel?.abort()
    const debut = texte.trim()
    if (!ASSEZ.test(debut)) return fermer()
    enCours.current.minuteur = setTimeout(() => {
      const appel = (enCours.current.appel = new AbortController())
      chercher(debut, appel.signal)
        .catch(() => [])
        .then((trouvees) => {
          if (appel.signal.aborted) return
          setPropositions(trouvees)
          setActive(-1)
        })
    }, 250)
  }

  const choisir = (a: AdresseProposee) => {
    fermer()
    onChoix(a)
    saisie.current?.blur() // referme le clavier : le code postal et la ville remplis se voient
  }

  const auClavier = (e: KeyboardEvent) => {
    if (!ouverte) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const pas = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (i < 0 && pas < 0 ? propositions.length - 1 : (i + pas + propositions.length) % propositions.length))
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault()
      choisir(propositions[active])
    } else if (e.key === 'Escape') {
      fermer()
    }
  }

  return (
    <div ref={cadre} className="relative scroll-mt-[150px]">
      <input
        {...champ}
        ref={saisie}
        id={id}
        type="text"
        value={value}
        onChange={(e) => taper(e.target.value)}
        onKeyDown={auClavier}
        onBlur={fermer}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={ouverte}
        aria-controls={`${id}-liste`}
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
      />
      {ouverte && (
        <ul
          id={`${id}-liste`}
          role="listbox"
          aria-label="Adresses proposées"
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-[300px] overflow-y-auto rounded-bouton border border-contour bg-white shadow-lg"
        >
          {propositions.map((a, i) => (
            <li
              key={`${a.rue}-${a.codePostal}-${a.ville}`}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              // Le champ garde le focus : la liste reste là jusqu'au choix.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choisir(a)}
              className={`flex min-h-[52px] cursor-pointer items-center gap-3 border-b border-ligne px-4 py-2 last:border-b-0 hover:bg-sage ${i === active ? 'bg-sage' : ''}`}
            >
              <MapPin className="h-[18px] w-[18px] flex-none" aria-hidden="true" />
              <span className="text-[15px] leading-snug">
                {a.rue}
                <span className="block text-ink-mute">
                  {a.codePostal} {a.ville}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
