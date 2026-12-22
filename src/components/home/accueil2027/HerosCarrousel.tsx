'use client'

import { Fragment, useCallback, useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface DiapoRendue {
  cle: string
  alt: string
  titre: string[]
  h1?: string
  texte: string
  fetes: string | null
  boutons: { label: string; href: string }[]
  /** Note Google, première image seulement. */
  avis?: { texte: string; href: string } | null
  image: { large: string; srcSet: string; sizes: string; telephone: string }
}

/** Durée d'une image, la même que l'animation `avance` de la barre (globals.css). */
const DUREE = 6500
/** Image suivante pas encore reçue (réseau lent) : on attend plutôt que de montrer du noir. */
const ATTENTE = 1000
/** Déplacement du doigt, en px, à partir duquel on change d'image. */
const GLISSEMENT = 45

/**
 * Les images du haut de l'accueil. Défilement coupé au survol, au clavier (focus
 * visible), quand l'onglet est caché, avec le bouton pause, et d'emblée si le
 * visiteur demande moins d'animations. Toutes les diapositives occupent la même
 * case de grille : la hauteur est celle de la plus haute, sans saut.
 */
export default function HerosCarrousel({ diapos }: { diapos: DiapoRendue[] }) {
  const total = diapos.length
  const [n, setN] = useState(0)
  const [pret, setPret] = useState(false)
  const [lecture, setLecture] = useState(false)
  const [retenu, setRetenu] = useState({ survol: false, clavier: false, cache: false })
  // Images demandées : la première, puis la suivante une fois la page affichée.
  const [demandees, setDemandees] = useState<ReadonlySet<number>>(() => new Set([0]))
  const recues = useRef(new Set([0]))
  const doigt = useRef<{ x: number; y: number } | null>(null)
  const marche = lecture && total > 1 && !retenu.survol && !retenu.clavier && !retenu.cache

  const aller = useCallback((i: number) => setN(((i % total) + total) % total), [total])

  useEffect(() => {
    const demarrer = () => {
      setPret(true)
      setLecture(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    }
    const visibilite = () => setRetenu((r) => ({ ...r, cache: document.hidden }))
    visibilite()
    if (document.readyState === 'complete') demarrer()
    else window.addEventListener('load', demarrer, { once: true })
    document.addEventListener('visibilitychange', visibilite)
    return () => {
      window.removeEventListener('load', demarrer)
      document.removeEventListener('visibilitychange', visibilite)
    }
  }, [])

  useEffect(() => {
    if (!pret) return
    const voulues = [n, (n + 1) % total]
    setDemandees((d) => (voulues.every((i) => d.has(i)) ? d : new Set([...d, ...voulues])))
  }, [pret, n, total])

  useEffect(() => {
    if (!marche) return
    const suivante = (n + 1) % total
    let t: ReturnType<typeof setTimeout>
    const avancer = () => {
      if (recues.current.has(suivante)) aller(suivante)
      else t = setTimeout(avancer, ATTENTE)
    }
    t = setTimeout(avancer, DUREE)
    return () => clearTimeout(t)
  }, [marche, n, total, aller])

  const touche = (e: KeyboardEvent) => {
    if (total < 2 || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    e.preventDefault()
    aller(n + (e.key === 'ArrowLeft' ? -1 : 1))
  }
  const lacher = (e: TouchEvent) => {
    const debut = doigt.current
    doigt.current = null
    if (!debut || total < 2) return
    const dx = e.changedTouches[0].clientX - debut.x
    const dy = e.changedTouches[0].clientY - debut.y
    if (Math.abs(dx) > GLISSEMENT && Math.abs(dx) > Math.abs(dy)) aller(n + (dx < 0 ? 1 : -1))
  }

  return (
    <section
      aria-roledescription="carrousel"
      aria-label="À la une"
      className="relative grid min-h-[max(520px,min(80vh,780px))] overflow-hidden bg-[#0a0a0a] text-white supports-[height:1svh]:min-h-[max(520px,min(80svh,780px))]"
      onKeyDown={touche}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setRetenu((r) => ({ ...r, survol: true }))}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setRetenu((r) => ({ ...r, survol: false }))}
      onFocus={(e) => {
        const clavier = e.target.matches(':focus-visible')
        setRetenu((r) => ({ ...r, clavier }))
      }}
      onBlur={() => setRetenu((r) => ({ ...r, clavier: false }))}
      onTouchStart={(e) => (doigt.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={lacher}
      onTouchCancel={() => (doigt.current = null)}
    >
      {/* Annoncé seulement quand rien ne défile tout seul. */}
      <div aria-live={marche ? 'off' : 'polite'} className="contents">
        {diapos.map((d, i) => {
          const Titre = i === 0 ? 'h1' : 'h2'
          return (
            <div
              key={d.cle}
              role="group"
              aria-roledescription="diapositive"
              aria-label={`${i + 1} sur ${total}`}
              className={cn(
                'relative isolate flex items-end transition-[opacity,visibility] duration-700 [grid-area:1/1] motion-reduce:transition-none',
                i === n ? 'visible opacity-100' : 'invisible opacity-0'
              )}
            >
              {demandees.has(i) && (
                <picture>
                  <source media="(max-width: 760px)" srcSet={d.image.telephone} width={810} height={1080} />
                  {/* eslint-disable-next-line @next/next/no-img-element -- deux cadrages selon la largeur, variantes fixes (lib/images-locales) */}
                  <img
                    src={d.image.large}
                    srcSet={d.image.srcSet}
                    sizes={d.image.sizes}
                    width={3840}
                    height={1200}
                    alt={d.alt}
                    fetchPriority={i === 0 ? 'high' : 'low'}
                    onLoad={() => recues.current.add(i)}
                    onError={() => recues.current.add(i)}
                    // Écran très large (plus de 2 800 px) : l'image est coupée en hauteur, on garde le haut du pot.
                    className="absolute inset-0 -z-10 h-full w-full object-cover object-[50%_0] min-[761px]:object-[62%_38%] min-[2800px]:object-[62%_15%]"
                  />
                </picture>
              )}
              {/* Voiles sous le texte. Au-dessus de 760 px, celui du bas part sous le pied du pot et celui
                  de gauche passe derrière le titre, jamais devant le produit. */}
              <div
                aria-hidden="true"
                className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,#0a0a0a00_38%,#0a0a0ae0_78%,#0a0a0a_100%)] min-[761px]:bg-[linear-gradient(90deg,#0a0a0ab3_0,#0a0a0a99_min(36vw,540px),#0a0a0a00_min(48vw,720px)),linear-gradient(180deg,#0a0a0a00_60%,#0a0a0ad9_100%)]"
              />
              {/* Sur téléphone, un voile de plus suit le texte : sur un petit écran, il monte devant le produit. */}
              <div className="pleine-largeur w-full pb-[66px] pt-24 max-[760px]:bg-[linear-gradient(180deg,#0a0a0a00_36px,#0a0a0a73_100px)] min-[761px]:pb-[74px]">
                {/* Trois lignes : sur téléphone, seule la dernière va à la ligne, sinon la première passe devant le produit. */}
                <Titre
                  className={cn(
                    // La taille avant l'interligne : cn retire un interligne placé avant une taille.
                    d.titre.length > 2 ? 'text-[clamp(40px,13.4vw,72px)]' : 'text-[clamp(46px,14.5vw,72px)]',
                    // Même dessin pour les cinq images (h1 puis h2). Plus étroit sur
                    // téléphone : deux lignes, le nom du produit reste visible.
                    'font-[760] uppercase leading-[0.96] tracking-[-0.005em] [font-stretch:68%] min-[761px]:text-[clamp(54px,8vw,120px)] min-[761px]:leading-[0.97] min-[761px]:[font-stretch:74%]'
                  )}
                >
                  {d.titre.map((ligne, l) => (
                    <Fragment key={ligne}>
                      {l > 0 && <br className={cn(l < d.titre.length - 1 && 'hidden min-[761px]:inline')} />}
                      {ligne}{' '}
                    </Fragment>
                  ))}
                  {d.h1 && (
                    <span className="mt-3 block max-w-[52ch] font-sans text-[clamp(16px,1.35vw,19px)] font-normal normal-case leading-[1.45] tracking-normal [font-stretch:100%] min-[761px]:mt-4">
                      {d.h1}
                    </span>
                  )}
                </Titre>
                <p
                  className={cn(
                    'max-w-[42ch] text-[clamp(16px,1.35vw,19px)] leading-[1.45]',
                    !d.h1 && 'mt-3 min-[761px]:mt-4'
                  )}
                >
                  {d.texte}
                </p>
                {d.fetes && (
                  <Link
                    href="/stores#horaires-fetes"
                    className="mt-1 flex min-h-[44px] max-w-[46ch] items-center text-[15px] font-semibold leading-snug underline underline-offset-[3px]"
                  >
                    {d.fetes}
                  </Link>
                )}
                <div className={cn('flex flex-wrap gap-2 min-[761px]:gap-2.5', d.fetes ? 'mt-2' : 'mt-4 min-[761px]:mt-5')}>
                  {d.boutons.map((b, k) => (
                    <Link
                      key={b.href}
                      href={b.href}
                      {...(b.href.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' })}
                      className={cn(
                        'bouton max-[760px]:min-h-[48px] max-[760px]:px-[15px] max-[760px]:text-[15px]',
                        k === 0 ? 'bouton-blanc' : 'bouton-contour'
                      )}
                    >
                      {b.label}
                    </Link>
                  ))}
                </div>
                {d.avis && (
                  <a
                    href={d.avis.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    // Petit téléphone : la ligne ferait monter le titre sur le produit.
                    className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 [@media(max-width:760px)_and_(max-height:700px)]:hidden text-[14px] font-medium underline-offset-[3px] hover:underline min-[761px]:mt-2 min-[761px]:text-[15px]"
                  >
                    <span aria-hidden="true">★</span>
                    <span>
                      {d.avis.texte}
                      <span className="max-[379px]:hidden"> · Boutique à Coignières</span>
                    </span>
                  </a>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {pret && total > 1 && (
        <div className="pleine-largeur absolute inset-x-0 bottom-3 flex items-center">
          {diapos.map((d, i) => (
            <button
              key={d.cle}
              type="button"
              aria-label={`Image ${i + 1} : ${d.titre.join(' ')}`}
              aria-current={i === n || undefined}
              onClick={() => aller(i)}
              className="grid h-11 max-w-[44px] flex-1 place-items-center"
            >
              <span className="block h-[3px] w-[32px] max-w-[74%] overflow-hidden bg-white/40">
                {i === n && <span className={cn('block h-full origin-left bg-white', marche && 'avance')} />}
              </span>
            </button>
          ))}
          <div className="ml-auto flex flex-none">
            <Commande label="Image précédente" onClick={() => aller(n - 1)} Icone={ChevronLeft} />
            <Commande
              label={lecture ? 'Mettre en pause' : 'Faire défiler'}
              onClick={() => {
                setLecture((l) => !l)
                // Relancé au clavier : le focus est encore sur ce bouton, il ne doit pas retenir le défilement.
                setRetenu((r) => ({ ...r, clavier: false }))
              }}
              Icone={lecture ? Pause : Play}
            />
            <Commande label="Image suivante" onClick={() => aller(n + 1)} Icone={ChevronRight} />
          </div>
        </div>
      )}
    </section>
  )
}

function Commande({ label, onClick, Icone }: { label: string; onClick: () => void; Icone: typeof Pause }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="grid h-11 w-11 place-items-center">
      <Icone aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
    </button>
  )
}
