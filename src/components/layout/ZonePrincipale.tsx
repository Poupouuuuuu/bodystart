'use client'

import type { ReactNode } from 'react'

/**
 * `<main>` rendu par un composant client, à cause d'un défaut de React 19.2 :
 * un élément HTML dont l'enfant direct attend un morceau de page pas encore reçu
 * (Next découpe au-delà de 3 200 caractères) est rejoué sans remettre le curseur
 * d'hydratation en place. React attend alors `<main>`, trouve son premier enfant
 * et refait toute la page (erreur 418, intermittente, d'autant plus fréquente que
 * la page est riche ; cause trouvée le 22/12/2026). Ici l'enfant direct de
 * `<main>` est `Contenu`, toujours présent : c'est lui qui attend.
 */
export default function ZonePrincipale({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <main id="main" className={className}>
      <Contenu>{children}</Contenu>
    </main>
  )
}

function Contenu({ children }: { children: ReactNode }) {
  return children
}
