import { Fragment } from 'react'
import Link from 'next/link'
import Image from '@/components/ui/Image'

/**
 * Les rayons, en photo de la boutique (maquette validée le 22/12/2026). La
 * maquette réunit créatine et acides aminés : ce sont deux pages sur le site,
 * donc deux tuiles, pour qu'aucune des deux ne perde son lien.
 */
const RAYONS = [
  { label: 'Protéines', href: '/categories/proteines', photo: '/accueil/rayon-proteines.webp' },
  { label: 'Créatine', href: '/categories/creatine', photo: '/boutique/pyramide-creatine.webp' },
  { label: 'Acides aminés', href: '/categories/acides-amines', photo: '/accueil/rayon-acides-amines.webp' },
  { label: 'Prise de masse', href: '/products?cat=proteines&tag=gainer', photo: '/accueil/rayon-prise-de-masse.webp' },
  { label: 'Barres et boissons', href: '/categories/barres-proteinees', photo: '/accueil/rayon-barres-boissons.webp' },
  { label: 'Santé et bien-être', href: '/categories/sante', photo: '/accueil/rayon-sante.webp' },
]

export default function Rayons() {
  return (
    <section aria-labelledby="titre-rayons" className="pleine-largeur pt-[clamp(44px,5vw,76px)]">
      <h2 id="titre-rayons" className="mb-[22px] text-[clamp(30px,3.6vw,46px)]">
        Les rayons
      </h2>
      {/* Sous 1 061 px : piste à faire glisser, sans JavaScript. */}
      <ul className="piste snap-x snap-mandatory gap-[3px] min-[1061px]:grid min-[1061px]:grid-cols-6">
        {RAYONS.map((r) => (
          <li key={r.href} className="flex-[0_0_clamp(210px,38vw,300px)] snap-start min-[1061px]:flex-auto">
            <Link href={r.href} className="group relative flex aspect-[3/4] items-end overflow-hidden bg-[#111] text-white">
              <Image
                src={r.photo}
                alt=""
                fill
                sizes="(max-width: 1060px) 300px, 17vw"
                className="object-cover transition-transform duration-[600ms] ease-[cubic-bezier(.2,.7,.2,1)] group-hover:scale-[1.045]"
              />
              <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,#0000_45%,#000000cc)]" />
              <span className="titre-condense relative p-[18px] text-[clamp(23px,2vw,32px)] leading-[0.95]">
                {/* « bien-être » ne se coupe pas au trait d'union. */}
                {r.label.split(' ').map((mot, i) => (
                  <Fragment key={i}>
                    {i > 0 && ' '}
                    <span className="whitespace-nowrap">{mot}</span>
                  </Fragment>
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
