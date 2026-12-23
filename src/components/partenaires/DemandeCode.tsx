'use client'

import Link from 'next/link'
import { useState } from 'react'
import { fixe } from '@/components/marketing/PageProgramme'
import { GENRES, normaliserCode } from '@/lib/partenaires/regles'
import { Case, Champ } from './champs'

const PANNE = "Ta demande n'est pas partie. Réessaie, ou appelle-nous au 07 61 84 75 80."

export default function DemandeCode() {
  const [etat, setEtat] = useState<'repos' | 'envoi' | 'recue'>('repos')
  const [erreur, setErreur] = useState<string | null>(null)
  const [code, setCode] = useState('')

  async function envoyer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setEtat('envoi')
    setErreur(null)
    const f = Object.fromEntries(new FormData(e.currentTarget))
    const res = await fetch('/api/partenaires/demande', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...f, code, majeur: f.majeur === 'on', regles: f.regles === 'on' }),
    }).catch(() => null)
    if (res?.ok) return setEtat('recue')
    const corps = (await res?.json().catch(() => null)) as { error?: string } | null
    setErreur(corps?.error?.includes(' ') ? corps.error : PANNE)
    setEtat('repos')
  }

  if (etat === 'recue') {
    return (
      // Bien plus court que le formulaire : sans ce défilement, le téléphone montre le pied de page.
      <p role="status" ref={(p) => p?.scrollIntoView({ block: 'center' })} className="max-w-[56ch] text-[18px]">
        C&apos;est noté, ta demande est bien arrivée. On te répond par e-mail.
      </p>
    )
  }
  return (
    <form onSubmit={envoyer} className="max-w-[760px]">
      <div className="grid gap-x-5 gap-y-4 min-[701px]:grid-cols-2">
        <Champ id="prenom" label="Prénom" required maxLength={60} autoComplete="given-name" />
        <fieldset>
          <legend className="mb-2 block text-[15px] font-semibold">Tu es</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(GENRES).map(([v, t]) => (
              <label
                key={v}
                className="flex min-h-[54px] cursor-pointer items-center rounded-bouton border border-ink-mute bg-white px-4 text-[16px] has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
              >
                <input type="radio" name="genre" value={v} required className="sr-only" />
                {t}
              </label>
            ))}
          </div>
        </fieldset>
        <Champ id="email" label="E-mail" type="email" required maxLength={160} autoComplete="email" />
        <Champ id="telephone" label="Mobile (pour ta cagnotte)" type="tel" required maxLength={32} autoComplete="tel" />
        <Champ
          id="code"
          label="Le code que tu veux"
          required
          maxLength={24}
          autoComplete="off"
          autoCapitalize="characters"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          onBlur={() => setCode(normaliserCode(code))}
          aide={fixe('Des lettres et des chiffres, sans espace. Exemple : ton prénom ou le nom de ton club.')}
        />
      </div>
      <details className="mt-4">
        <summary className="inline-flex min-h-[44px] cursor-pointer items-center underline underline-offset-[3px]">Ajouter ton Instagram ou ta ville (facultatif)</summary>
        <div className="mt-2 grid gap-x-5 gap-y-4 min-[701px]:grid-cols-2">
          <Champ id="compte" label="Compte Instagram ou site" maxLength={120} autoCapitalize="none" />
          <Champ id="ville" label="Ville" maxLength={80} autoComplete="address-level2" />
        </div>
      </details>
      <div className="mt-3 grid gap-2">
        <Case id="majeur" aide="Programme réservé aux majeurs">
          J&apos;ai 18 ans ou plus
        </Case>
        <Case id="regles">J&apos;ai lu les règles du programme</Case>
      </div>
      {erreur && (
        <p role="alert" className="mt-4 font-medium text-terracotta">
          {erreur}
        </p>
      )}
      <button type="submit" disabled={etat === 'envoi'} className="bouton mt-5 max-[480px]:w-full">
        {etat === 'envoi' ? 'Envoi…' : 'Envoyer ma demande'}
      </button>
      <p className="mt-4 max-w-[62ch] text-[14.5px] text-ink-mute">
        Tes informations servent uniquement à créer et à suivre ton code partenaire.{' '}
        <Link href="/confidentialite" className="inline-flex min-h-[44px] items-center underline underline-offset-[3px]">
          Confidentialité
        </Link>
      </p>
    </form>
  )
}
