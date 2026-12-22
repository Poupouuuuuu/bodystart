import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Un jeton lu par Tailwind sans valeur dans globals.css rend la couleur
// invisible (texte ou bouton transparent), sans aucune erreur au build.
const lire = (f: string) => readFileSync(join(process.cwd(), f), 'utf8')
const config = lire('tailwind.config.ts')
const css = lire('src/styles/globals.css')

describe('jetons de couleur', () => {
  const lus = [...config.matchAll(/jeton\('([a-z-]+)'\)/g)].map((m) => m[1])
  const ombres = [...config.matchAll(/var\(--color-([a-z-]+)\)/g)].map((m) => m[1])

  it('sont bien lus depuis les variables CSS', () => {
    expect(lus).toHaveLength(13)
    expect(ombres).toContain('ombre')
  })

  it.each([...new Set([...lus, ...ombres])])('--color-%s a une valeur en canaux R V B', (nom) => {
    const valeur = css.match(new RegExp(`--color-${nom}:\\s*([^;]+);`))?.[1] ?? ''
    expect(valeur).toMatch(/^\d{1,3} \d{1,3} \d{1,3}$/)
    expect(valeur.split(' ').every((n) => Number(n) <= 255)).toBe(true)
  })
})
