'use client'

/**
 * Liste de produits (refonte 2027) : « Tous les produits » et chaque page de
 * rayon. Onglets de famille, tri, parfum, puis la grille. Les filtres vivent dans
 * l'adresse (lib/liste-produits), sans appel au serveur : tout le rayon est déjà
 * dans la page.
 *
 * Rendu serveur : la liste entière sans filtre, visible sans JavaScript. Seule la
 * lecture de l'adresse est isolée dans un <Suspense>, qui n'affiche rien : un
 * <Suspense> autour de la grille la cacherait tant que le JS n'a pas tourné.
 */
import { Fragment, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Rangee from '@/components/liste/Rangee'
import { TuileBoutique, TuileGuide } from '@/components/liste/Tuiles'
import PaginationCatalogue from '@/components/product/PaginationCatalogue'
import { ProductCardShop } from '@/components/product/ProductCardShop'
import { nombreDePages, PAR_PAGE } from '@/lib/catalogue'
import {
  construireListe,
  ecrireFiltres,
  filtresDepart,
  lireFiltres,
  memesFiltres,
  OBJECTIFS_LISTE,
  trisDe,
  type Compte,
  type Filtres,
  type Tri,
} from '@/lib/liste-produits'
import { fondFamille } from '@/lib/parfums-familles'
import type { ShopifyProduct } from '@/lib/shopify/types'

interface Props {
  /** Dans l'ordre des ventes de Shopify. */
  produits: ShopifyProduct[]
  /** Page d'un rayon : ce rayon, sans onglets des autres. */
  rayon?: string
  /** Page d'une famille du rayon (gainers…) : pas de tuile qui renvoie vers les autres familles. */
  uneFamille?: boolean
  /** Stock à Coignières par produit (« Plus que 3 »). */
  stockByProductId?: Record<string, number>
  /** « Tous les produits » : 12 cartes, « Voir plus », et les liens des pages suivantes. */
  parPages?: boolean
}

/** Place des deux tuiles du rayon protéines (maquette) : après 4 cartes, puis après 16. */
const APRES_GUIDE = 4
const APRES_BOUTIQUE = 16

/** Retour depuis une fiche : position et nombre de cartes, si l'adresse est la même. */
const CLE_RETOUR = 'bs-liste-retour'
const DUREE_RETOUR = 30 * 60 * 1000

function LecteurAdresse({ onLire }: { onLire: (params: URLSearchParams) => unknown }) {
  const params = useSearchParams()
  useEffect(() => {
    onLire(new URLSearchParams(params.toString()))
  }, [params, onLire])
  return null
}

export default function ListeProduits({ produits, rayon, uneFamille = false, stockByProductId, parPages = false }: Props) {
  const rayonFixe = rayon ?? null
  const [filtres, setFiltres] = useState<Filtres>(() => filtresDepart(rayonFixe))
  // Cartes montrées par « Voir plus », pour cette sélection-là : une autre repart à 12.
  const [plus, setPlus] = useState<{ pour: Filtres; n: number } | null>(null)
  const visibles = plus && memesFiltres(plus.pour, filtres) ? plus.n : PAR_PAGE
  const racine = useRef<HTMLDivElement>(null)

  const liste = useMemo(() => construireListe(produits, filtres), [produits, filtres])
  const affichees = parPages ? liste.lignes.slice(0, visibles) : liste.lignes

  const recevoir = useCallback(
    (params: URLSearchParams) => {
      const lus = lireFiltres(params, rayonFixe)
      setFiltres((avant) => (memesFiltres(avant, lus) ? avant : lus))
      return lus
    },
    [rayonFixe]
  )

  function changer(partie: Partial<Filtres>) {
    const suivants = { ...filtres, ...partie }
    setFiltres(suivants)
    // History API : suivie par useSearchParams, sans requête au serveur.
    const { pathname, search, hash } = window.location
    window.history.replaceState(null, '', pathname + ecrireFiltres(search, suivants, rayonFixe) + hash)
  }

  // ─── Ouverture : filtres de l'adresse, puis retour depuis une fiche ───
  useEffect(() => {
    const lus = recevoir(new URLSearchParams(window.location.search))
    let retour: { adresse: string; y: number; visibles: number; ts: number } | null = null
    try {
      retour = JSON.parse(sessionStorage.getItem(CLE_RETOUR) ?? 'null')
    } catch {
      /* stockage indisponible : la page s'ouvre en haut */
    }
    const oublier = () => {
      try {
        sessionStorage.removeItem(CLE_RETOUR)
      } catch {
        /* idem */
      }
    }
    if (!retour) return
    const ici = window.location.pathname + window.location.search
    if (retour.adresse !== ici || Date.now() - retour.ts > DUREE_RETOUR) return oublier()
    const { y } = retour
    setPlus({ pour: lus, n: Math.max(PAR_PAGE, retour.visibles) })
    // Deux images : les filtres de l'adresse et les cartes sont alors en place.
    let suite = 0
    const image = requestAnimationFrame(() => {
      suite = requestAnimationFrame(() => {
        window.scrollTo({ top: y, behavior: 'instant' })
        oublier()
      })
    })
    return () => {
      cancelAnimationFrame(image)
      cancelAnimationFrame(suite)
    }
  }, [recevoir])

  function retenir(e: React.MouseEvent) {
    const el = e.target as HTMLElement
    if (el.closest('button') || !el.closest('a[href^="/products/"]')) return
    try {
      sessionStorage.setItem(
        CLE_RETOUR,
        JSON.stringify({
          adresse: window.location.pathname + window.location.search,
          y: window.scrollY,
          visibles,
          ts: Date.now(),
        })
      )
    } catch {
      /* sans mémoire, le retour ouvre la liste en haut */
    }
  }

  // La tuile disparaît quand elle filtre : le focus va sur l'onglet choisi.
  function depuisLaTuile(famille: string) {
    changer({ famille })
    requestAnimationFrame(() => {
      racine.current?.querySelector<HTMLElement>('[data-familles] [aria-pressed="true"]')?.focus({ preventScroll: true })
      window.scrollTo({ top: 0, behavior: 'instant' })
    })
  }

  const parDefaut = memesFiltres(filtres, filtresDepart(rayonFixe))
  const tuiles = rayon === 'proteines' && !uneFamille && !filtres.famille && !filtres.parfum
  const objectif = OBJECTIFS_LISTE.find((o) => o.cle === filtres.objectif)
  const n = liste.lignes.length

  const onglets = (comptes: Compte[], actif: string | null, total: number, choisir: (cle: string | null) => void) =>
    [{ cle: '', label: 'Tout', compte: total }, ...comptes].map((c) => (
      <button
        key={c.cle}
        type="button"
        aria-pressed={(actif ?? '') === c.cle}
        onClick={() => choisir(c.cle || null)}
        className="onglet"
      >
        {c.label}
        <small className="ml-1.5 text-[13px] font-[450] opacity-70">{c.compte}</small>
      </button>
    ))

  const familles = liste.familles.length > 1 && (
    <div data-familles className="min-w-0">
      <Rangee libelle="Familles" actif={filtres.famille} className="gap-2 py-1">
        {onglets(liste.familles, filtres.famille, liste.total, (famille) => changer({ famille }))}
      </Rangee>
    </div>
  )

  return (
    <div ref={racine} className="pleine-largeur">
      <Suspense fallback={null}>
        <LecteurAdresse onLire={recevoir} />
      </Suspense>

      {/* Un seul produit : rien à trier ni à filtrer. */}
      {liste.catalogue > 1 ? (
        <div className="mb-3 mt-[18px] flex flex-col gap-x-7 gap-y-3 min-[761px]:mb-5 min-[761px]:mt-[22px] min-[761px]:flex-row min-[761px]:items-start min-[761px]:justify-between">
          <div className="flex min-w-0 flex-col gap-1.5">
            {!rayonFixe && (
              <Rangee libelle="Rayons" actif={filtres.rayon} className="gap-2 py-1">
                {onglets(liste.rayons, filtres.rayon, liste.catalogue, (cle) => changer({ rayon: cle, famille: null }))}
              </Rangee>
            )}
            {familles}
          </div>
          <label className="flex flex-none items-center justify-between gap-2 text-[15px] text-ink-mute min-[761px]:pt-1">
            Trier par
            <select
              value={filtres.tri}
              onChange={(e) => changer({ tri: e.target.value as Tri })}
              className="min-h-[44px] max-w-[240px] flex-1 rounded-bouton border border-contour bg-white px-2.5 text-[16px] font-semibold text-ink"
            >
              {trisDe(rayonFixe).map((t) => (
                <option key={t.cle} value={t.cle}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <div className="h-[22px]" />
      )}

      {(liste.parfums.length > 1 || filtres.parfum) && (
        <Rangee libelle="Parfum" actif={filtres.parfum} className="mb-[22px] items-center gap-1">
          <span aria-hidden="true" className="mr-2.5 flex-none text-[15px] text-ink-mute">
            Parfum
          </span>
          {liste.parfums.map((f) => {
            const choisi = filtres.parfum === f.cle
            return (
              <button
                key={f.cle}
                type="button"
                aria-pressed={choisi}
                onClick={() => changer({ parfum: choisi ? null : f.cle })}
                className="inline-flex min-h-[44px] flex-none items-center gap-2 border-b-2 border-transparent pl-2 pr-3 text-[15px] font-medium transition-colors aria-pressed:border-ink aria-pressed:font-[650] [@media(hover:hover)]:hover:border-ligne [@media(hover:hover)]:aria-pressed:hover:border-ink"
              >
                <i
                  aria-hidden="true"
                  className="h-[22px] w-[22px] rounded-pastille shadow-[inset_0_0_0_1px_rgb(0_0_0/0.17)]"
                  style={{ background: fondFamille(f) }}
                />
                {f.label}
              </button>
            )
          })}
          {filtres.parfum && (
            <button
              type="button"
              onClick={() => changer({ parfum: null })}
              className="min-h-[44px] flex-none px-3 text-[15px] text-ink-mute underline underline-offset-[3px]"
            >
              Effacer
            </button>
          )}
        </Rangee>
      )}

      {objectif && (
        <p className="mb-[22px] flex flex-wrap items-center gap-x-3 text-[15px]">
          <span>
            Objectif&nbsp;: <b className="font-[650]">{objectif.label}</b>
          </span>
          <button
            type="button"
            onClick={() => changer({ objectif: null })}
            className="min-h-[44px] text-ink-mute underline underline-offset-[3px]"
          >
            Effacer
          </button>
        </p>
      )}

      <p role="status" className="sr-only">
        {n === 0 ? 'Aucun produit' : n === 1 ? '1 produit' : `${n} produits`}
      </p>

      {n > 0 ? (
        <div
          onClickCapture={retenir}
          className="grid grid-cols-2 gap-x-grille gap-y-7 md:grid-cols-3 md:gap-y-[34px] min-[1061px]:grid-cols-4"
        >
          {affichees.map(({ produit, varianteId }, i) => (
            <Fragment key={produit.id}>
              {tuiles && i === APRES_GUIDE && <TuileGuide onChoisir={depuisLaTuile} />}
              {tuiles && i === APRES_BOUTIQUE && <TuileBoutique />}
              <ProductCardShop
                product={produit}
                varianteId={varianteId}
                parfumSeul
                stockAtStore={stockByProductId?.[produit.id]}
                prioritaire={i < 2}
              />
            </Fragment>
          ))}
        </div>
      ) : (
        <p className="py-11 text-[18px]">
          {filtres.parfum ? 'Rien en stock dans ce parfum. ' : 'Aucun produit ici pour le moment. '}
          <button
            type="button"
            onClick={() => changer(filtres.parfum ? { parfum: null } : filtresDepart(rayonFixe))}
            className="min-h-[44px] font-[650] underline underline-offset-[3px]"
          >
            {filtres.parfum ? 'Voir tous les parfums' : 'Voir tous les produits'}
          </button>
        </p>
      )}

      {parPages && visibles < n && (
        <div className="mt-9 text-center">
          <button type="button" onClick={() => setPlus({ pour: filtres, n: visibles + PAR_PAGE })} className="bouton bouton-clair">
            Voir plus
          </button>
          <p className="mt-2.5 text-[14px] text-ink-mute">
            {affichees.length} produits affichés sur {n}
          </p>
        </div>
      )}
      {/* Les pages /products/page/N reprennent la vue par défaut, pas une liste filtrée. */}
      {parPages && parDefaut && <PaginationCatalogue page={1} pages={nombreDePages(n)} />}
    </div>
  )
}
