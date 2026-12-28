import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import config from '../../next.config.js'

const fichiers = (dossier: string): string[] =>
  readdirSync(dossier, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? fichiers(join(dossier, e.name)) : /(?<!\.test)\.tsx?$/.test(e.name) ? [join(dossier, e.name)] : []
  )

describe('règle de sécurité du navigateur (CSP)', () => {
  it('chaque site appelé par un écran est autorisé (28/12/2026 : les propositions d’adresses étaient bloquées)', async () => {
    const regles = await config.headers!()
    const csp = regles.flatMap((r) => r.headers).find((h) => h.key.startsWith('Content-Security-Policy'))!.value
    const autorises = csp.split('; ').find((d) => d.startsWith('connect-src '))!.split(' ')
    const appels = fichiers('src/components')
      .concat(fichiers('src/context'), fichiers('src/hooks'))
      .flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/fetch\(\s*[`'"](https:\/\/[^/`'"]+)/g)].map((m) => m[1]))
    expect(appels).toContain('https://data.geopf.fr')
    expect(appels.filter((site) => !autorises.includes(site))).toEqual([])
  })
})
