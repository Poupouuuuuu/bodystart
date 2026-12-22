import Image from '@/components/ui/Image'
import { cn } from '@/lib/utils'
import type { ChiffresCles } from '@/lib/dose-fiche'
import type { Rayon } from '@/lib/rayon-fiche'

/** Photo du rayon, prise à Coignières. Sans photo de ce rayon : une vue de la boutique. */
const PHOTOS: Record<string, { photo: string; legende: string }> = {
  '/categories/proteines': { photo: '/accueil/rayon-proteines.webp', legende: 'Le rayon protéines, à Coignières' },
  '/categories/creatine': { photo: '/boutique/pyramide-creatine.webp', legende: 'Le rayon créatine, à Coignières' },
  '/categories/acides-amines': { photo: '/accueil/rayon-acides-amines.webp', legende: 'Le rayon acides aminés, à Coignières' },
  '/categories/barres-proteinees': { photo: '/accueil/rayon-barres-boissons.webp', legende: 'Barres et boissons, à Coignières' },
  '/categories/sante': { photo: '/accueil/rayon-sante.webp', legende: 'Le rayon santé, à Coignières' },
}
const BOUTIQUE = { photo: '/assets/interieur.webp', legende: 'La boutique, à Coignières' }

/**
 * Sous la photo de la fiche : jusqu'à 3 chiffres lus dans le tableau
 * nutritionnel (lib/dose-fiche), et le rayon en photo. Sans chiffre sûr, la
 * photo prend toute la largeur.
 */
export default function ChiffresFiche({ chiffres, rayon }: { chiffres: ChiffresCles | null; rayon: Rayon }) {
  const { photo, legende } = PHOTOS[rayon.href] ?? BOUTIQUE
  return (
    <div className={cn('mx-[var(--marge-gauche)] mt-grille min-[901px]:mr-0', chiffres && 'grid gap-grille min-[561px]:grid-cols-2')}>
      {chiffres && (
        <div className="flex flex-col justify-center gap-[clamp(18px,2.2vw,30px)] rounded-bloc bg-ink px-[clamp(20px,2.8vw,40px)] py-[clamp(30px,3.6vw,54px)] text-white">
          {chiffres.chiffres.map((c) => (
            <p key={c.texte}>
              <strong className="titre-section block text-[clamp(42px,4.8vw,70px)] !leading-[0.95] [font-stretch:78%]">
                {c.valeur}
              </strong>
              <span className="mt-1.5 block text-[15.5px] leading-snug text-[#cfcdc8]">{c.texte}</span>
            </p>
          ))}
          {chiffres.parfum && <p className="text-[14px] text-[#a9a6a0]">Parfum {chiffres.parfum}</p>}
        </div>
      )}
      <figure className={cn('relative overflow-hidden rounded-bloc', chiffres ? 'min-h-[300px] min-[561px]:min-h-[420px]' : 'h-[300px] min-[561px]:h-[420px]')}>
        <Image
          src={photo}
          alt=""
          fill
          loading="lazy"
          sizes={chiffres ? '(max-width: 560px) 100vw, (max-width: 900px) 50vw, 29vw' : '(max-width: 900px) 100vw, 58vw'}
          className="object-cover"
        />
        <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-5 pb-4 pt-14 text-[15px] font-medium text-white">
          {legende}
        </figcaption>
      </figure>
    </div>
  )
}
