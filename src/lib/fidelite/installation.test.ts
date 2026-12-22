import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { assembler, assemblerPartenaires } from '../../../scripts/cagnotte-sql.mjs'
import { BONS } from './regles'

describe('fichier à coller dans Supabase', () => {
  it('à jour avec les migrations (sinon : node scripts/cagnotte-sql.mjs)', () => {
    expect(readFileSync('supabase/cagnotte/installer.sql', 'utf8')).toBe(assembler())
    expect(readFileSync('supabase/cagnotte/partenaires.sql', 'utf8')).toBe(assemblerPartenaires())
  })

  it('les seuils des étiquettes en base sont ceux des bons', () => {
    const sql = readFileSync('supabase/migrations/00025_cagnotte_regle_2026_12_22.sql', 'utf8')
    for (const b of BONS) expect(sql).toContain(`>= ${b.cents} then ${b.cents}`)
  })
})
