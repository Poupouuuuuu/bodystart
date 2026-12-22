/**
 * Precautions d'emploi V2 - statique, identique sur toutes les fiches.
 * Texte legal de base, place en bas de fiche, discret.
 * Pas un metafield (volontairement, pour ne pas creer 1000 fois la meme
 * chose cote Shopify). Si un jour un produit a des precautions specifiques
 * en plus, on pourra ajouter un metafield custom.precautions_specifiques
 * qui s'affiche EN PLUS de ce bloc generique.
 */
export default function PrecautionsEmploiV2() {
  return (
    <section aria-labelledby="titre-precautions" className="pleine-largeur pt-[clamp(36px,4vw,60px)]">
      <div className="max-w-[80ch] border-t border-ligne pt-4 text-[14px] leading-[1.55] text-ink-mute">
        <h2 id="titre-precautions" className="mb-1 font-sans text-[14px] font-[650] normal-case leading-snug tracking-normal text-ink [font-stretch:100%]">
          Précautions d&apos;emploi
        </h2>
        <p>
          Ne pas dépasser la dose journalière recommandée. Un complément alimentaire ne se substitue pas à une
          alimentation variée et équilibrée ni à un mode de vie sain. Tenir hors de portée des enfants. Déconseillé aux
          femmes enceintes et allaitantes sans avis médical.
        </p>
      </div>
    </section>
  )
}
