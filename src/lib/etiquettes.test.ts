import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

// Mentions démenties par les pots photographiés le 24/12/2026 (Iso Zero, BCAA
// 8.1.1, Protimuscle) : elles ne reviennent dans aucun texte du site.
const FAUSSES = [/V94[- ]?001/i, /sport[ -]?protect/i, /85[ \u00a0\u202f]*% d[’']isolat/i, /usine (de )?(la marque|Nutrimuscle)/i, /certifiée? anti-?dopage/i]

it('aucun texte ne reprend une mention absente de l’étiquette', () => {
  const fichiers = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? fichiers(join(d, f)) : [join(d, f)]))
  const fautifs = fichiers('src')
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))
    .flatMap((f) => FAUSSES.filter((r) => r.test(readFileSync(f, 'utf8'))).map((r) => `${f} : ${r}`))
  expect(fautifs).toEqual([])
})
