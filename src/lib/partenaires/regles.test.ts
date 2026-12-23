import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { accord, texteAccord, VERSION_ACCORD } from './accord'
import { normaliserCode, PALIERS, palierSuivant, refusCode, tauxPour } from './regles'

describe('taux du partenaire', () => {
  it('5 %, 7 % dès 600 €, 10 % dès 1 500 €', () => {
    expect([0, 59_999, 60_000, 149_999, 150_000].map((t) => tauxPour(t))).toEqual([500, 500, 700, 700, 1000])
  })
  it('un taux promis ne descend jamais, et on n’annonce que ce qui l’améliore', () => {
    expect(tauxPour(0, 1000)).toBe(1000)
    expect(palierSuivant(0, 1000)).toBeNull()
    expect(palierSuivant(10_000, 700)).toEqual({ tauxBp: 1000, manqueCents: 140_000 })
    expect(palierSuivant(10_000)).toEqual({ tauxBp: 700, manqueCents: 50_000 })
  })
  it('mêmes seuils en base', () => {
    const sql = readFileSync('supabase/migrations/00028_partenaires_2026_12_22.sql', 'utf8')
    for (const p of PALIERS.slice(1)) expect(sql).toContain(`p_total_cents >= ${p.desCents} then ${p.tauxBp}`)
  })
})

describe('code demandé', () => {
  it('mis en forme', () => expect(normaliserCode(' Élodie coach! ')).toBe('ELODIECOACH'))
  it.each(['NOLHAN', 'CLUB78', 'JADE', 'LYNA', 'LYDIA', 'AMBRE', 'BONNIE', 'BLACKY', 'NOELLE', 'COACHVIBE'])('%s : accepté', (c) => expect(refusCode(c)).toBeNull())
  it.each(['AB', 'NOLHAN10', 'JADE20', 'BON', 'BON5', 'DIAMANT27', 'BIENVENUE5', 'CREA', 'NOEL26', 'BLACK', 'BODYSTART', 'BODYSTARTCLUB'])('%s : refusé', (c) => expect(refusCode(c)).not.toBeNull())
})

describe('accord', () => {
  const champs = { nom: 'Club Test', adresse: '1 rue des Essais, 78310 Coignières', pays: 'France', siret: '12345678900011', email: 'club@exemple.invalid', code: 'CLUB' }

  it('version 1 : changer un mot demande une nouvelle version', () => {
    // Empreinte du texte de la version en cours. Si elle change : VERSION_ACCORD + 1, puis la nouvelle empreinte ici.
    const empreintes: Record<number, string> = { 1: 'b577a1b832677073' }
    expect(createHash('sha256').update(JSON.stringify(accord(champs))).digest('hex').slice(0, 16)).toBe(empreintes[VERSION_ACCORD])
  })
  it('texte gardé : champs remplis, heure de Paris, version', () => {
    const t = texteAccord(champs, new Date('2027-01-05T17:30:00Z'))
    expect(t).toContain('Club Test, 1 rue des Essais, 78310 Coignières, club@exemple.invalid, résidence fiscale : France. Numéro SIRET : 12345678900011.')
    expect(t).toContain('Un code personnel lui est attribué : CLUB.')
    expect(t).toMatch(/Accepté en ligne dans l'espace client le 5 janvier 2027 à 18:30:00 \(heure de Paris\), version 1\.$/)
    expect(texteAccord({ ...champs, siret: null }, new Date())).not.toContain('Numéro SIRET')
  })
})
