'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Rangée de filtres : elle défile au doigt sur téléphone et passe à la ligne sur
 * ordinateur. Le filtre choisi est ramené dans la vue (lien direct `?tag=`),
 * sans faire défiler la page.
 */
export default function Rangee({
  libelle,
  actif,
  className,
  children,
}: {
  libelle: string
  /** Change quand un autre filtre est choisi. */
  actif: string | null
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    const cible = el?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!el || !cible || !actif) return
    const [r, c] = [el.getBoundingClientRect(), cible.getBoundingClientRect()]
    if (c.left < r.left || c.right > r.right) el.scrollLeft += c.left - r.left - 16
  }, [actif])
  return (
    <div
      ref={ref}
      role="group"
      aria-label={libelle}
      className={cn('piste min-[761px]:mx-0 min-[761px]:flex-wrap min-[761px]:overflow-visible min-[761px]:px-0', className)}
    >
      {children}
    </div>
  )
}
