import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { A_DIRE, avecCode, MENTION, POSTS, STORIES, STORY_SANS_IMAGE } from './kit'

describe('kit partenaire', () => {
  const tous = [...STORIES, ...POSTS]
  it('chaque texte commence par la mention obligatoire et porte le code', () => {
    for (const v of [...tous, STORY_SANS_IMAGE]) {
      expect(v.texte.startsWith(MENTION)).toBe(true)
      expect(avecCode(v.texte, 'MARTIN')).toContain('MARTIN')
    }
    for (const t of [...tous.map((v) => v.texte), ...A_DIRE.map((d) => d.phrase)]) expect(avecCode(t, 'MARTIN')).not.toContain('[')
  })
  it('chaque image existe, et le code tombe dedans', () => {
    for (const v of tous) {
      expect(existsSync(join(process.cwd(), 'public', v.image))).toBe(true)
      expect(v.cadre.base).toBeLessThan(v.hauteur)
    }
    expect(tous.map((v) => v.hauteur)).toEqual([1920, 1920, 1920, 1920, 1920, 1350, 1350, 1350])
  })
})
