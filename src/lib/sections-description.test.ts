import { describe, expect, it } from 'vitest'
import { separerModeEmploi } from './sections-description'

const mots = (html: string | null) => (html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

describe('separerModeEmploi : le texte est déplacé, jamais réécrit ni perdu', () => {
  it('paragraphe « Comment l’utiliser » en gras', () => {
    const { description, modeEmploi } = separerModeEmploi(
      "<p><strong>Une whey.</strong></p><p><strong>Comment l'utiliser :</strong> une dose de 30 g.</p><p><strong>Allergènes :</strong> lait.</p>"
    )
    expect(mots(modeEmploi)).toBe("Comment l'utiliser : une dose de 30 g.")
    expect(mots(description)).toBe('Une whey. Allergènes : lait.')
  })

  it('titre h3 et sa liste, jusqu’au titre suivant ; la phrase sur la boutique reste dans la description', () => {
    const { description, modeEmploi } = separerModeEmploi(
      "<p>Intro.</p><h3>Comment l'utiliser</h3><p>Une dose.</p><ul><li>Matin</li></ul><p>Retrait gratuit à Coignières.</p><h3>Bon à savoir</h3><p>Suite.</p>"
    )
    expect(mots(modeEmploi)).toBe('Une dose. Matin')
    expect(mots(description)).toBe('Intro. Retrait gratuit à Coignières. Bon à savoir Suite.')
  })

  it('texte hors des blocs connus : rien n’est découpé', () => {
    const html = "Texte nu <p><strong>Comment l'utiliser :</strong> une dose.</p>"
    expect(separerModeEmploi(html)).toEqual({ description: html, modeEmploi: null })
  })

  it('sans mode d’emploi, ou sans description', () => {
    expect(separerModeEmploi('<p>Un shaker.</p>')).toEqual({ description: '<p>Un shaker.</p>', modeEmploi: null })
    expect(separerModeEmploi(null)).toEqual({ description: '', modeEmploi: null })
  })
})
