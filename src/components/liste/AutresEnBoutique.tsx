import Link from 'next/link'
import SansCoupure from '@/components/ui/SansCoupure'
import { AUTRES_EN_BOUTIQUE } from '@/lib/en-boutique'
import { frenchSpacing } from '@/lib/typo'
import { cn } from '@/lib/utils'

/** Boosters, brûleurs et pré-workouts vendus au comptoir : textes dans lib/en-boutique. */
export default function AutresEnBoutique({ className }: { className?: string }) {
  return (
    <section
      aria-labelledby="autres-en-boutique"
      className={cn(
        'pleine-largeur grid gap-x-[clamp(24px,6vw,96px)] gap-y-3.5 bg-sage py-[clamp(32px,4vw,60px)] min-[761px]:grid-cols-[5fr_7fr]',
        className
      )}
    >
      <h2 id="autres-en-boutique" className="text-balance text-[clamp(28px,3vw,40px)]">
        <SansCoupure texte={AUTRES_EN_BOUTIQUE.titre} />
      </h2>
      <div>
        <p className="max-w-[54ch]">{frenchSpacing(AUTRES_EN_BOUTIQUE.texte)}</p>
        <Link href="/stores" className="bouton mt-5 max-[480px]:w-full">
          {AUTRES_EN_BOUTIQUE.bouton}
        </Link>
      </div>
    </section>
  )
}
