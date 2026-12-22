'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCustomer } from '@/context/CustomerContext'
import { setStoredToken } from '@/lib/shopify/customer'
import { MESSAGES_COMPTE, MOT_DE_PASSE_MIN } from '@/lib/erreurs-compte'

// Formulaire de /reset-password : le mot de passe part vers
// /api/compte/mot-de-passe, qui lit le lien Shopify dans le cookie httpOnly.
// En cas de succès, le client est connecté (jeton gardé comme après une
// connexion) puis envoyé sur son compte.

const CHAMP =
  'w-full rounded-xl border border-spruce/20 bg-white px-5 py-3.5 text-[16px] font-medium text-ink transition-all placeholder:text-ink-mute/60 focus:border-fresh focus:outline-none focus:ring-1 focus:ring-fresh/30 md:text-[14px]'

export default function FormulaireNouveauMotDePasse({ activation }: { activation: boolean }) {
  const router = useRouter()
  const { refreshCustomer } = useCustomer()
  const [motDePasse, setMotDePasse] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreurs, setErreurs] = useState<string[]>([])
  const [lienExpire, setLienExpire] = useState(false)

  async function valider(e: React.FormEvent) {
    e.preventDefault()
    if (motDePasse !== confirmation) {
      setErreurs([MESSAGES_COMPTE.motsDePasseDifferents])
      return
    }
    setEnvoi(true)
    setErreurs([])
    try {
      const res = await fetch('/api/compte/mot-de-passe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: motDePasse }),
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.accessToken && data?.expiresAt) {
        setStoredToken(data.accessToken, data.expiresAt)
        await refreshCustomer()
        router.push('/account')
        return
      }
      setErreurs(Array.isArray(data?.messages) && data.messages.length ? data.messages : [MESSAGES_COMPTE.nouveauMotDePasseImpossible])
      setLienExpire(Boolean(data?.lienExpire))
    } catch {
      setErreurs([MESSAGES_COMPTE.nouveauMotDePasseImpossible])
    }
    setEnvoi(false)
  }

  if (lienExpire) {
    return (
      <div className="text-center">
        <p role="alert" className="mb-8 text-[15px] font-medium text-ink">
          {erreurs[0] ?? MESSAGES_COMPTE.lienExpire}
        </p>
        <Link href="/forgot-password" className="btn-primary press w-full">
          Recevoir un nouveau lien
        </Link>
      </div>
    )
  }

  return (
    <form onSubmit={valider} className="space-y-6">
      {erreurs.length > 0 && (
        <div role="alert" className="space-y-1 rounded-xl border border-terracotta/20 bg-terracotta/10 p-4 text-[13px] font-medium text-terracotta">
          {erreurs.map((m) => (
            <p key={m}>{m}</p>
          ))}
        </div>
      )}
      <div>
        <label htmlFor="nouveau-mot-de-passe" className="mb-2 block text-[12px] font-semibold text-ink">
          {activation ? 'Mot de passe' : 'Nouveau mot de passe'}
        </label>
        <input
          id="nouveau-mot-de-passe"
          type="password"
          required
          minLength={MOT_DE_PASSE_MIN}
          maxLength={40}
          autoComplete="new-password"
          aria-describedby="regles-mot-de-passe"
          className={CHAMP}
          value={motDePasse}
          onChange={(e) => setMotDePasse(e.target.value)}
        />
        <p id="regles-mot-de-passe" className="mt-2 text-[12px] text-ink-mute">
          {MOT_DE_PASSE_MIN} à 40 caractères, sans espace au début ni à la fin.
        </p>
      </div>
      <div>
        <label htmlFor="confirmation-mot-de-passe" className="mb-2 block text-[12px] font-semibold text-ink">
          Confirme le mot de passe
        </label>
        <input
          id="confirmation-mot-de-passe"
          type="password"
          required
          minLength={MOT_DE_PASSE_MIN}
          maxLength={40}
          autoComplete="new-password"
          className={CHAMP}
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
        />
      </div>
      <button type="submit" disabled={envoi} className="btn-primary press w-full disabled:opacity-60">
        {envoi ? 'Enregistrement…' : activation ? 'Activer mon compte' : 'Enregistrer et me connecter'}
      </button>
    </form>
  )
}
