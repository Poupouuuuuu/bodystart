/** Attente de l'espace client : mêmes masses que TableauDeBord, rien ne saute à l'arrivée. */
export default function SqueletteCompte() {
  return (
    <div role="status" className="mx-auto max-w-[1440px] animate-pulse pb-[clamp(44px,5vw,76px)] motion-reduce:animate-none">
      <span className="sr-only">Chargement de ton espace…</span>
      <div className="pleine-largeur pb-[clamp(18px,2vw,26px)] pt-[clamp(26px,3.4vw,48px)]">
        <div className="h-[clamp(38px,5vw,68px)] w-[260px] max-w-full rounded-bouton bg-sage" />
      </div>
      <div className="bloc h-[560px] bg-sage min-[901px]:h-[360px]" />
      <div className="pleine-largeur grid gap-[clamp(36px,4vw,60px)] py-[clamp(38px,4.4vw,68px)] min-[901px]:grid-cols-[7fr_6fr]">
        {[0, 1].map((i) => (
          <div key={i} className="space-y-4">
            <div className="h-9 w-40 rounded-bouton bg-sage" />
            <div className="h-24 rounded-carte bg-sage" />
            <div className="h-24 rounded-carte bg-sage" />
          </div>
        ))}
      </div>
    </div>
  )
}
