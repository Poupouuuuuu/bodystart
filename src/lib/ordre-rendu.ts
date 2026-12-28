// ============================================================
// Une page dont rien n'a changé doit sortir identique, au caractère près
// ============================================================
// Vercel ne facture pas la réécriture d'une page refaite à l'identique (mesuré le
// 28/12/2026 : 0 unité pour 2 pages identiques, 95 pour 10 pages au contenu
// inchangé). Or l'en-tête, la page et ses balises se préparent en parallèle : selon
// la lecture qui répondait la première, Next numérotait autrement les morceaux de la
// page, et 82 % des régénérations réécrivaient tout pour rien.
//
// Ici, les lectures partent toujours ensemble (aucune attente ajoutée au réseau),
// mais leurs réponses sont livrées dans l'ordre où elles ont été demandées. Même
// ordre à chaque rendu, donc même page.
//
// - File propre à chaque rendu (cache de React) ; hors d'un rendu (routes API,
//   tâches), chaque lecture a la sienne : rien ne change.
// - Une lecture faite à l'intérieur d'une autre (fonction mise en cache qui appelle
//   Shopify) ne prend pas de place dans la file : elle s'attendrait elle-même.
// - Une lecture bloquée ne retient pas les autres plus de PATIENCE_MS.
//
// Serveur seulement. Testé dans ordre-rendu.test.ts.
import { AsyncLocalStorage } from 'node:async_hooks'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { porteOrdre, type Lecture } from './ordre-rendu-porte'

/** Au-delà, on livre dans le désordre : une page réécrite pour rien vaut mieux qu'une page en attente. */
export const PATIENCE_MS = 4000


/** Laisse React finir ce que la réponse précédente a débloqué, puis l'écrire (il passe par setImmediate pour les deux). */
async function souffler(): Promise<void> {
  for (let i = 0; i < 4; i++) await new Promise<void>((r) => setImmediate(r))
}
const patience = () => new Promise<void>((r) => setTimeout(r, PATIENCE_MS).unref?.())

export function creerFile(): Lecture {
  let precedente: Promise<unknown> = Promise.resolve()
  return <T>(lire: () => Promise<T>): Promise<T> => {
    const reponse = lire()
    const avant = precedente
    const livree = (async () => {
      await Promise.allSettled([reponse])
      await Promise.race([avant, patience()])
      await souffler()
      return reponse
    })()
    precedente = livree.then(souffler, souffler)
    return livree
  }
}

const fileDuRendu = cache(creerFile)
const dedans = new AsyncLocalStorage<true>()

export const enOrdre: Lecture = (lire) => (dedans.getStore() ? lire() : fileDuRendu()(() => dedans.run(true, lire)))

/** unstable_cache de Next, livré dans l'ordre. */
export function cacheOrdonne<A extends unknown[], R>(lire: (...a: A) => Promise<R>, cles?: string[], options?: { revalidate?: number | false; tags?: string[] }) {
  const enCache = unstable_cache(lire, cles, options)
  return (...a: A): Promise<R> => enOrdre(() => enCache(...a))
}

// lib/shopify/client est aussi dans le navigateur : il lit cette porte, sans importer ce fichier.
porteOrdre().enOrdre = enOrdre
