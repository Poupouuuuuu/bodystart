// Notifications « toast » chargées À LA DEMANDE.
//
// PERF (2026-09-05) : react-hot-toast (+ goober) pesait ~20 Ko gzip dans le
// bundle initial de toutes les pages, importé statiquement par CartContext.
// Or un toast n'apparaît qu'après une action (ajout au panier, erreur…).
// Ici la bibliothèque n'est importée qu'au premier appel ; le composant
// <ToasterLazy> (root layout) se monte sur l'événement émis juste avant.
// API conservée : `toast.success(msg)` / `toast.error(msg)` (mêmes appels
// qu'avant, simplement asynchrones — personne ne lisait la valeur de retour).

import { createElement } from 'react'

export const TOAST_WAKE_EVENT = 'bs:toast'

type ToastLib = typeof import('react-hot-toast')['default']

let libPromise: Promise<ToastLib> | null = null

function load(): Promise<ToastLib> {
  if (!libPromise) libPromise = import('react-hot-toast').then((m) => m.default)
  return libPromise
}

function wake() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(TOAST_WAKE_EVENT))
}

export interface ToastOpts {
  duration?: number
  icon?: string
  id?: string
  /** Un bouton dans le message ; l'appuyer ferme le message. */
  action?: { libelle: string; faire: () => void }
}

async function show(kind: 'success' | 'error' | 'info', message: string, { action, ...opts }: ToastOpts = {}): Promise<void> {
  wake()
  try {
    const t = await load()
    if (action) {
      t(
        (x) =>
          createElement(
            'span',
            { className: 'flex items-center gap-3' },
            message,
            createElement(
              'button',
              {
                type: 'button',
                className: 'min-h-[44px] flex-shrink-0 font-semibold underline underline-offset-[3px]',
                onClick: () => {
                  t.dismiss(x.id)
                  action.faire()
                },
              },
              action.libelle
            )
          ),
        opts
      )
    } else if (kind === 'info') t(message, opts)
    else t[kind](message, opts)
  } catch {
    // Bibliothèque indisponible (réseau) : on ne bloque jamais l'action métier.
  }
}

export const toast = {
  success: (message: string, opts?: ToastOpts) => show('success', message, opts),
  error: (message: string, opts?: ToastOpts) => show('error', message, opts),
  /** Toast neutre (ex. avec `{ icon: '⚠️' }`). */
  info: (message: string, opts?: ToastOpts) => show('info', message, opts),
  /** Ferme un message, seulement si la bibliothèque est déjà là. */
  fermer: (id: string) => void libPromise?.then((t) => t.dismiss(id)).catch(() => {}),
}
