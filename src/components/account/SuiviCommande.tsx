import type { Suivi } from '@/lib/compte'
import { cn } from '@/lib/utils'

/** Commande en cours : où elle en est, et le lien du transporteur s'il existe. */
export default function SuiviCommande({ numero, suivi }: { numero: number; suivi: Suivi }) {
  return (
    <section
      aria-label={`Suivi de la commande ${numero}`}
      className="bloc bloc-dedans mb-grille grid items-center gap-x-10 gap-y-5 bg-sage py-[clamp(20px,2.2vw,30px)] min-[901px]:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto]"
    >
      <div>
        <p className="text-[19px] font-[650] leading-[1.3]">{suivi.titre}</p>
        <p className="mt-0.5 text-[15px] text-ink-mute">
          Commande {numero} : {suivi.detail}
        </p>
      </div>
      <ol className="grid grid-cols-3 gap-1.5 text-[14px]">
        {suivi.etapes.map((e) => (
          <li
            key={e.label}
            aria-current={e.courante ? 'step' : undefined}
            className={cn(
              'relative pt-[15px] leading-tight before:absolute before:inset-x-0 before:top-0 before:h-1.5 before:rounded-rond',
              e.faite ? 'before:bg-ink' : 'text-ink-mute before:bg-contour',
              e.courante && 'font-bold'
            )}
          >
            {e.label}
          </li>
        ))}
      </ol>
      {suivi.colis.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {suivi.colis.map((c, i) => (
            <a key={c.url} href={c.url} target="_blank" rel="noopener noreferrer" className="bouton bouton-clair max-[480px]:w-full">
              {suivi.colis.length > 1 ? `Suivre le colis ${i + 1}` : 'Suivre mon colis'}
              <span className="sr-only">{c.transporteur ? `, ${c.transporteur}` : ''} (nouvel onglet)</span>
            </a>
          ))}
        </div>
      )}
    </section>
  )
}
