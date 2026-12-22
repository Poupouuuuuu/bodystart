import { readFileSync } from 'fs'
import { join } from 'path'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ZonePrincipale from './ZonePrincipale'

describe('ZonePrincipale', () => {
  it('rend <main id="main"> et son contenu côté serveur', () => {
    expect(renderToString(<ZonePrincipale className="flex-1">Contenu</ZonePrincipale>)).toBe(
      '<main id="main" class="flex-1">Contenu</main>'
    )
  })

  it('le layout de la boutique ne rend pas <main> lui-même (erreur React 418)', () => {
    const layout = readFileSync(join(__dirname, '../../app/(nutrition)/layout.tsx'), 'utf8')
    expect(layout).toContain('<ZonePrincipale')
    expect(layout).not.toMatch(/<main\b/)
  })
})
