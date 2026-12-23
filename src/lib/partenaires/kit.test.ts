import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { A_DIRE, avecCode, MENTION, POSTS, STORIES } from './kit'

describe('kit partenaire', () => {
  const tous = [...STORIES, ...POSTS]
  it('chaque texte commence par la mention obligatoire et porte le code', () => {
    for (const v of tous) {
      expect(v.texte.startsWith(MENTION)).toBe(true)
      expect(avecCode(v.texte, 'MARTIN')).toContain('MARTIN')
    }
    for (const t of [...tous.map((v) => v.texte), ...A_DIRE]) expect(avecCode(t, 'MARTIN')).not.toContain('[')
  })
  it('chaque image existe ; les stories ont un cadre à remplir, pas les posts', () => {
    for (const v of tous) expect(existsSync(join(process.cwd(), 'public', v.image))).toBe(true)
    expect([STORIES.every((v) => v.ligne), POSTS.some((v) => v.ligne)]).toEqual([true, false])
  })
})
