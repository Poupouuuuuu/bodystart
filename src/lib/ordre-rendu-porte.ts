/** Livre les réponses dans l'ordre des demandes (lib/ordre-rendu). */
export type Lecture = <T>(lire: () => Promise<T>) => Promise<T>

/**
 * Relie lib/shopify/client (aussi dans le navigateur) à lib/ordre-rendu (serveur
 * seulement). Vide dans le navigateur et dans les tests : les lectures passent telles quelles.
 */
export function porteOrdre(): { enOrdre?: Lecture } {
  const g = globalThis as { __ordreRendu?: { enOrdre?: Lecture } }
  return (g.__ordreRendu ??= {})
}
