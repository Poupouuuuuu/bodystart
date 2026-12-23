'use client'

// Modal de sélection d'un point relais Mondial Relay.
// Le widget officiel (jQuery + Leaflet + plugin ParcelShopPicker) est chargé
// EN LAZY, uniquement quand ce composant est monté (= modal ouverte). Rien
// n'entre dans le bundle global ni dans le <head> au chargement initial : on
// protège les Core Web Vitals. Si une ressource est bloquée (adblock, réseau),
// on remonte l'échec au parent qui masque proprement le bloc, sans erreur.

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Loader2 } from 'lucide-react'
import { MR_BRAND, type ParcelShop } from '@/lib/mondialRelay'

// ─── Ressources externes (officielles Mondial Relay) ───────────
const JQUERY_SRC = 'https://ajax.googleapis.com/ajax/libs/jquery/2.2.4/jquery.min.js'
const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
const LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
const MR_PLUGIN_SRC =
  'https://widget.mondialrelay.com/parcelshop-picker/jquery.plugin.mondialrelay.parcelshoppicker.min.js'

// ─── Typage minimal du widget (pas de @types/jquery dans le projet) ───
interface MRParcelShopData {
  ID?: string
  Nom?: string
  Adresse1?: string
  Adresse2?: string
  CP?: string
  Ville?: string
  Pays?: string
}
interface MRPickerOptions {
  Target: string
  Brand: string
  Country: string
  PostCode?: string
  ColLivMod?: string
  NbResults?: number
  ShowResultsOnMap?: boolean
  Responsive?: boolean
  OnParcelShopSelected?: (data: MRParcelShopData) => void
}
type MRjQueryInstance = { MR_ParcelShopPicker?: (opts: MRPickerOptions) => void }
type MRjQuery = ((selector: Element | string) => MRjQueryInstance) & {
  fn?: { MR_ParcelShopPicker?: unknown }
}
declare global {
  interface Window {
    jQuery?: MRjQuery
    L?: unknown
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-mr-src="${src}"]`)
    if (existing) {
      if (existing.dataset.loaded === 'true') return resolve()
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error(`load error: ${src}`)))
      return
    }
    const s = document.createElement('script')
    s.src = src
    s.async = true
    s.dataset.mrSrc = src
    s.addEventListener('load', () => {
      s.dataset.loaded = 'true'
      resolve()
    })
    s.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)))
    document.body.appendChild(s)
  })
}

function loadCss(href: string): void {
  if (document.querySelector(`link[data-mr-css="${href}"]`)) return
  const l = document.createElement('link')
  l.rel = 'stylesheet'
  l.href = href
  l.dataset.mrCss = href
  document.head.appendChild(l)
}

// Chaîne de chargement mémoïsée (une seule fois par page). En cas d'échec on
// réinitialise la promesse pour permettre une nouvelle tentative ultérieure.
let widgetChain: Promise<void> | null = null
function loadMondialRelayWidget(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'))
  if (window.jQuery?.fn?.MR_ParcelShopPicker) return Promise.resolve()
  if (widgetChain) return widgetChain
  widgetChain = (async () => {
    loadCss(LEAFLET_CSS)
    if (!window.jQuery) await loadScript(JQUERY_SRC)
    if (!window.L) await loadScript(LEAFLET_JS)
    await loadScript(MR_PLUGIN_SRC)
    if (!window.jQuery?.fn?.MR_ParcelShopPicker) {
      throw new Error('MR_ParcelShopPicker plugin missing after load')
    }
  })()
  widgetChain.catch(() => {
    widgetChain = null
  })
  return widgetChain
}

/** Au-delà, on rend la main au client : la carte ne doit pas tourner sans fin. */
const ATTENTE_MAX_MS = 12_000

interface Props {
  postCode?: string
  onClose: () => void
  onSelected: (shop: ParcelShop) => void
  /** Chargement impossible (script bloqué) → le parent masque le bloc. */
  onUnavailable: () => void
}

export default function MondialRelayPicker({ postCode, onClose, onSelected, onUnavailable }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready'>('loading')

  // refs pour ne pas relancer l'init si les callbacks changent d'identité
  const onSelectedRef = useRef(onSelected)
  onSelectedRef.current = onSelected
  const onUnavailableRef = useRef(onUnavailable)
  onUnavailableRef.current = onUnavailable
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    let cancelled = false
    let minuteur: ReturnType<typeof setTimeout> | undefined
    const attente = new Promise<never>((_, refuser) => {
      minuteur = setTimeout(() => refuser(new Error('Mondial Relay ne répond pas')), ATTENTE_MAX_MS)
    })
    Promise.race([loadMondialRelayWidget(), attente])
      .then(() => {
        if (cancelled) return
        const $ = window.jQuery
        const el = containerRef.current
        if (!$ || !el) throw new Error('jQuery/container indisponible')
        $(el).MR_ParcelShopPicker?.({
          Target: '#mr-selected-id',
          Brand: MR_BRAND,
          Country: 'FR',
          PostCode: postCode || '',
          ColLivMod: '24R',
          NbResults: 7,
          ShowResultsOnMap: true,
          Responsive: true,
          OnParcelShopSelected: (data: MRParcelShopData) => {
            if (!data || !data.ID) return
            const shop: ParcelShop = {
              id: String(data.ID).trim(),
              name: (data.Nom || '').trim(),
              address: [data.Adresse1, data.Adresse2].filter(Boolean).join(' ').trim(),
              postalCode: (data.CP || '').trim(),
              city: (data.Ville || '').trim(),
              countryCode: (data.Pays || 'FR').trim(),
            }
            onSelectedRef.current(shop)
          },
        })
        setStatus('ready')
      })
      .catch(() => {
        if (cancelled) return
        onUnavailableRef.current()
      })
      .finally(() => clearTimeout(minuteur))
    return () => {
      cancelled = true
      clearTimeout(minuteur)
    }
    // init une seule fois au montage (postCode capturé à l'ouverture)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A11y (sprint 4) : la modale déclarait role="dialog" sans gestion clavier.
  // Escape ferme + focus initial sur le bouton Fermer au montage (le composant
  // n'est monté QUE quand la modale est ouverte).
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null
    closeBtnRef.current?.focus()
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (avant?.isConnected) avant.focus()
    }
  }, [])

  // Rendu hors du tiroir : il est transformé et défile sur un écran bas, un
  // élément `fixed` y resterait accroché au haut du contenu, hors de vue.
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex sm:items-center sm:justify-center bg-ink/50 text-ink animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Choisir un point relais"
      onClick={onClose}
    >
      <div
        className="bg-white w-full h-full sm:rounded-bloc sm:h-auto sm:max-h-[88vh] sm:max-w-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-ligne flex-shrink-0">
          <h2 className="text-[24px]">Choisis ton point relais</h2>
          <button
            ref={closeBtnRef}
            onClick={onClose}
            className="-mr-2.5 grid h-11 w-11 place-items-center"
            aria-label="Fermer"
          >
            <X className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        {/* Corps : le widget injecte recherche + liste + carte ici.
            Padding réduit sur mobile pour laisser la carte/liste pleine
            largeur ; overflow-x-hidden coupe tout résidu sous-pixel du widget. */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-2 sm:px-6 py-5 min-h-[55vh]">
          {status === 'loading' && (
            <div className="h-full min-h-[40vh] flex flex-col items-center justify-center text-ink-mute gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-ink" />
              <p className="text-[14.5px]">On charge la carte des relais…</p>
            </div>
          )}
          <div ref={containerRef} className="mr-widget" />
          {/* Cible technique requise par le widget (reçoit l'ID sélectionné) */}
          <input type="hidden" id="mr-selected-id" />
        </div>
      </div>
    </div>,
    document.body
  )
}
