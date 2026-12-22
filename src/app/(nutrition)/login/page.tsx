'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff } from 'lucide-react'
import ConnexionParCode from '@/components/account/ConnexionParCode'
import CadreConnexion, { CHAMP_COMPTE, LIBELLE_COMPTE } from '@/components/account/CadreConnexion'
import { useCustomer } from '@/context/CustomerContext'
import { CONNEXION_PAR_CODE } from '@/lib/connexion-code/config'
import { MESSAGES_COMPTE, messageErreurConnexion } from '@/lib/erreurs-compte'

/** Page demandée avant la connexion (?redirect=), chemin du site seulement. */
function destination(): string {
  const r = new URLSearchParams(window.location.search).get('redirect')
  return r && /^\/(?![/\\])/.test(r) ? r : '/account'
}

export default function LoginPage() {
  return CONNEXION_PAR_CODE ? <ConnexionParCode /> : <ConnexionParMotDePasse />
}

function ConnexionParMotDePasse() {
  const router = useRouter()
  const { login } = useCustomer()
  const [form, setForm] = useState({ email: '', password: '' })
  const [showPwd, setShowPwd] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(form.email)) {
      setError('Entre une adresse email valide.')
      return
    }
    if (form.password.length < 5) {
      setError('Le mot de passe doit contenir au moins 5 caractères.')
      return
    }

    setLoading(true)
    setError(null)
    // try/finally : une exception (réseau, limite Shopify) laissait le bouton
    // figé sur « Connexion… » sans message.
    try {
      const { errors } = await login(form.email, form.password)
      if (errors.length > 0) {
        setError(messageErreurConnexion(errors))
      } else {
        router.push(destination())
      }
    } catch {
      setError(MESSAGES_COMPTE.connexionImpossible)
    } finally {
      setLoading(false)
    }
  }

  return (
    <CadreConnexion titre="Connexion">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <p role="alert" className="rounded-bouton bg-terracotta/10 px-4 py-3 text-[15px] font-medium text-terracotta">
            {error}
          </p>
        )}
        <div>
          <label htmlFor="email" className={LIBELLE_COMPTE}>
            E-mail
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            className={CHAMP_COMPTE}
            placeholder="toi@exemple.fr"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="password" className={LIBELLE_COMPTE}>
              Mot de passe
            </label>
            <Link href="/forgot-password" className="-my-3 inline-flex min-h-[44px] items-center text-[15px] underline underline-offset-[3px]">
              Oublié&nbsp;?
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              type={showPwd ? 'text' : 'password'}
              required
              autoComplete="current-password"
              className={`${CHAMP_COMPTE} pr-14`}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
            <button
              type="button"
              onClick={() => setShowPwd(!showPwd)}
              className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center"
              aria-label={showPwd ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            >
              {showPwd ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
        </div>
        <button type="submit" disabled={loading} className="bouton w-full">
          {loading ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
      <p className="mt-5">
        Pas encore de compte&nbsp;?{' '}
        <Link href="/register" className="font-[650] underline underline-offset-[3px]">
          Crée-le ici
        </Link>
      </p>
      <p className="mt-1.5 text-[15px] text-ink-mute">
        Tu achètes déjà en boutique&nbsp;? Prends le même e-mail qu&apos;au comptoir.
      </p>
      <dl className="mt-6 border-t border-ligne">
        {[
          ['Tes commandes', 'Suivi et rachat en un clic'],
          ['Ta cagnotte', 'Utilisable dès 20\u00a0€'],
        ].map(([quoi, texte]) => (
          <div key={quoi} className="flex justify-between gap-3.5 border-b border-ligne py-[13px] last:border-b-0">
            <dt>{quoi}</dt>
            <dd className="text-right font-[650]">{texte}</dd>
          </div>
        ))}
      </dl>
    </CadreConnexion>
  )
}
