import Link from 'next/link'
import Image from '@/components/ui/Image'

const CADRE =
  'relative col-span-2 flex min-h-[340px] flex-col gap-[22px] overflow-hidden p-[clamp(20px,2.4vw,36px)] text-white [&_:focus-visible]:outline-white min-[761px]:aspect-[8/5] min-[761px]:min-h-0 min-[761px]:self-start'
const TITRE = 'text-[clamp(34px,4.2vw,62px)]'

/** Mêmes conseils que le texte du rayon (lib/categories). */
const CONSEILS = [
  { famille: 'whey', texte: 'Tu débutes, ou tu veux le meilleur rapport qualité-prix', label: 'Whey' },
  { famille: 'isolate', texte: 'Tu digères mal le lactose, ou tu es en sèche', label: 'Isolate' },
  { famille: 'gainer', texte: 'Tu as du mal à manger assez pour prendre du poids', label: 'Gainer' },
]

/** Rayon protéines : trois situations, trois familles. Un clic filtre la liste. */
export function TuileGuide({ onChoisir }: { onChoisir: (famille: string) => void }) {
  return (
    <div className={`${CADRE} justify-between bg-ink`}>
      <h2 className={TITRE}>Whey, isolate ou gainer&nbsp;?</h2>
      <ul>
        {CONSEILS.map((c) => (
          <li key={c.famille}>
            <button
              type="button"
              onClick={() => onChoisir(c.famille)}
              className="group flex min-h-[54px] w-full items-center justify-between gap-4 border-t border-white/25 text-left text-[clamp(15px,1.15vw,17px)] leading-[1.3] transition-[padding] duration-200 min-[761px]:min-h-[58px] [@media(hover:hover)]:hover:bg-white [@media(hover:hover)]:hover:px-3 [@media(hover:hover)]:hover:text-ink"
            >
              {c.texte}
              <b className="flex-none whitespace-nowrap border-b-[1.5px] border-current font-[650]">{c.label}</b>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Rayon protéines : invitation à passer en boutique, photo du rayon. */
export function TuileBoutique() {
  return (
    <Link href="/stores" className={`${CADRE} group justify-end bg-ink`}>
      <Image
        src="/accueil/rayon-proteines-large.webp"
        alt="Le rayon protéines de la boutique, à Coignières"
        fill
        loading="lazy"
        sizes="(max-width: 767px) 100vw, (max-width: 1060px) 66vw, 50vw"
        className="object-cover"
      />
      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-transparent from-35% to-black/85" />
      <span className="relative">
        <span className={`titre-condense block ${TITRE}`}>Viens le voir en rayon</span>
        <span className="mt-2.5 block max-w-[44ch] underline-offset-[3px] group-hover:underline">
          Du lundi au samedi, 11&nbsp;h à 19&nbsp;h, à Coignières. On t&apos;aide à choisir.
        </span>
      </span>
    </Link>
  )
}
