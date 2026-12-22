// « Mode d'emploi » de la fiche produit (refonte 2027).
//
// Les descriptions Shopify contiennent le mode d'emploi dans un paragraphe
// (« <p><strong>Comment l'utiliser :</strong> … ») ou sous un titre h3. La fiche
// le montre dans son propre volet : le texte est déplacé, jamais réécrit.
//
// Pur. Testé dans sections-description.test.ts.

export interface SectionsDescription {
  /** HTML sans le mode d'emploi. */
  description: string
  /** HTML du mode d'emploi, null quand la description n'en a pas. */
  modeEmploi: string | null
}

const BLOC = /<(p|h[1-6]|ul|ol|div|table)\b[^>]*>[\s\S]*?<\/\1>/gi
const TITRE_EMPLOI =
  /^(comment (l['’]utiliser|la boire|le boire|le prendre|la prendre|le préparer|la préparer|les prendre|les utiliser)|mode d['’]emploi|à utiliser)\b/i

// Sous un titre « Comment l'utiliser », la phrase sur le retrait en boutique n'en fait pas partie.
const PARLE_BOUTIQUE = /Coignières|Click\s*(&amp;|&)\s*Collect/i

const texte = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|\u00a0|\u202f/g, ' ')
    .replace(/&#39;|&rsquo;|&apos;/g, "'")
    .trim()

export function separerModeEmploi(html: string | null | undefined): SectionsDescription {
  const source = html ?? ''
  const blocs = source.match(BLOC) ?? []
  // Du texte hors des blocs connus : on ne découpe pas, rien ne doit se perdre.
  if (texte(source.replace(BLOC, '')) !== '') return { description: source, modeEmploi: null }

  const garde: string[] = []
  const emploi: string[] = []
  // Sous un titre h3 « Comment l'utiliser » : tout ce qui suit, jusqu'au titre suivant.
  let sousTitre = false
  // Après un paragraphe « Comment l'utiliser : » : une liste qui le complète.
  let apresParagraphe = false
  for (const bloc of blocs) {
    const balise = /^<(\w+)/.exec(bloc)![1].toLowerCase()
    const estTitre = /^h[1-6]$/.test(balise)
    const parleEmploi = TITRE_EMPLOI.test(texte(bloc))
    if (estTitre) {
      sousTitre = parleEmploi
      apresParagraphe = false
      // Le volet porte déjà le titre « Mode d'emploi ».
      if (!parleEmploi) garde.push(bloc)
      continue
    }
    const enGras = /^<p\b[^>]*>\s*<(strong|b)>/i.test(bloc)
    if ((sousTitre && !PARLE_BOUTIQUE.test(bloc)) || (parleEmploi && enGras) || (apresParagraphe && /^(ul|ol)$/.test(balise))) {
      emploi.push(bloc)
      apresParagraphe = true
      continue
    }
    apresParagraphe = false
    garde.push(bloc)
  }
  return { description: garde.join('\n'), modeEmploi: emploi.length ? emploi.join('\n') : null }
}
