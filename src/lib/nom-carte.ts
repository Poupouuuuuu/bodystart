// Nom court d'un produit sur les cartes (relecture de Gestion, 22/12/2026) :
// « Clear Fusion - Protéine » → « Clear Fusion ». Ce qui suit le premier « - »
// décrit le produit ou redit son format. Le nom complet reste dans le titre de la
// fiche, le texte alternatif des photos et l'aria-label des liens.
//
// Pur. Testé dans nom-carte.test.ts.

/** Tiret entouré d'espaces seulement : « L-Carnitine » et « V-Type BCAA » restent entiers. */
const COUPE = /\s+[-–—]\s+/

export function nomCarte(titre: string): string {
  return titre.split(COUPE)[0].trim() || titre
}

const FORMAT = /\d+(?:[.,]\d+)?\s*(?:kg|g|mg|ml|cl|l|litres?|g[ée]lules|capsules|softgels|comprim[ée]s|packs)(?![\p{L}])/iu

/** Format écrit après le tiret (« Gainer 6 kg » → « 6 kg »), quand la fiche n'en a pas d'autre. */
export function formatDuNom(titre: string): string | null {
  const suite = titre.split(COUPE).slice(1).join(' ')
  return suite.match(FORMAT)?.[0].replace(/\s+/g, '\u00a0').replace(/^(\d+(?:[.,]\d+)?)(\p{L})/u, '$1\u00a0$2') ?? null
}
