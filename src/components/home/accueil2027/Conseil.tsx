import Link from 'next/link'

/** Entrée du questionnaire /conseil, l'objectif déjà choisi (`?objectif=`, clés du guide). */
const OBJECTIFS = [
  { label: 'Prendre du muscle', href: '/conseil?objectif=muscle' },
  { label: 'Affiner ma silhouette', href: '/conseil?objectif=affiner' },
  { label: 'Énergie et endurance', href: '/conseil?objectif=endurance' },
  { label: 'Mieux récupérer', href: '/conseil?objectif=recuperation' },
  { label: 'Santé au quotidien', href: '/conseil?objectif=sante' },
]

export default function Conseil() {
  return (
    <section
      aria-labelledby="titre-conseil"
      className="mt-[clamp(48px,6vw,92px)] bg-ink py-[clamp(40px,5vw,76px)] text-white [&_:focus-visible]:outline-white"
    >
      <div className="pleine-largeur grid items-start gap-x-[60px] gap-y-7 min-[761px]:grid-cols-[5fr_7fr]">
        <div>
          <h2 id="titre-conseil" className="text-[clamp(30px,3.6vw,46px)]">
            Tu cherches quoi&nbsp;?
          </h2>
          <p className="mt-3.5 max-w-[36ch] text-[#c9c7c2]">
            Réponds à quelques questions, on te propose une sélection. Les mêmes conseils qu&apos;au comptoir.
          </p>
        </div>
        <ul className="border-t border-[#3a3a38]">
          {OBJECTIFS.map((o) => (
            <li key={o.href}>
              <Link
                href={o.href}
                className="flex items-center justify-between gap-4 border-b border-[#3a3a38] py-[17px] text-[clamp(20px,2vw,28px)] font-semibold leading-[1.15] transition-[padding] duration-[250ms] hover:pl-3"
              >
                {o.label}
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6 flex-none"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="M4 12h16M14 6l6 6-6 6" />
                </svg>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
