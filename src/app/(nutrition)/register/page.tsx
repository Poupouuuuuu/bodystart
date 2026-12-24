'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff } from 'lucide-react'
import ConnexionParCode from '@/components/account/ConnexionParCode'
import CadreConnexion, { CHAMP_COMPTE, LIBELLE_COMPTE } from '@/components/account/CadreConnexion'
import { useCustomer } from '@/context/CustomerContext'
import { CONNEXION_PAR_CODE } from '@/lib/connexion-code/config'
import { MESSAGES_COMPTE, MOT_DE_PASSE_MIN, messagesErreursInscription } from '@/lib/erreurs-compte'

export default function RegisterPage() {
  return CONNEXION_PAR_CODE ? <ConnexionParCode inscription /> : <InscriptionParMotDePasse />
}

function InscriptionParMotDePasse() {
  const router = useRouter()
  const { register } = useCustomer()

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    acceptsMarketing: false,
  })
  const [showPwd, setShowPwd] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const validationErrors: string[] = []

    if (!form.firstName.trim() || !form.lastName.trim()) {
      validationErrors.push('Le prénom et le nom sont obligatoires.')
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(form.email)) {
      validationErrors.push('Entre une adresse email valide.')
    }
    if (form.password.length < MOT_DE_PASSE_MIN) {
      validationErrors.push(MESSAGES_COMPTE.motDePasseCourt)
    }
    if (validationErrors.length > 0) {
      setErrors(validationErrors)
      return
    }

    setLoading(true)
    setErrors([])
    // try/finally : une exception (réseau, limite Shopify) laissait le bouton
    // figé. Les customerUserErrors sont traduits à partir de leur code
    // (lib/erreurs-compte), jamais affichés bruts.
    try {
      const { errors: apiErrors } = await register(form)
      if (apiErrors.length > 0) {
        setErrors(messagesErreursInscription(apiErrors))
      } else {
        // Abonnement marketing si coché — système unifié : consentement enregistré
        // dans Shopify (même route que le pied de page), plus d'audience Resend.
        if (form.acceptsMarketing) {
          try {
            await fetch('/api/subscribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: form.email }),
            })
          } catch {
            // Non bloquant — on continue
          }
        }
        router.push('/account')
      }
    } catch {
      setErrors([MESSAGES_COMPTE.inscriptionImpossible])
    } finally {
      setLoading(false)
    }
  }

  const champ = (cle: 'firstName' | 'lastName' | 'email', label: string, plus: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div>
      <label htmlFor={cle} className={LIBELLE_COMPTE}>
        {label}
      </label>
      <input
        id={cle}
        type="text"
        required
        className={CHAMP_COMPTE}
        value={form[cle]}
        onChange={(e) => setForm({ ...form, [cle]: e.target.value })}
        {...plus}
      />
    </div>
  )

  return (
    <CadreConnexion titre="Crée ton compte">
      <form onSubmit={handleSubmit} className="space-y-4">
        {errors.length > 0 && (
          <div role="alert" className="space-y-1 rounded-bouton bg-terracotta/10 px-4 py-3 text-[15px] font-medium text-terracotta">
            {errors.map((err) => (
              <p key={err}>{err}</p>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          {champ('firstName', 'Prénom', { autoComplete: 'given-name' })}
          {champ('lastName', 'Nom', { autoComplete: 'family-name' })}
        </div>
        {champ('email', 'E-mail', { type: 'email', autoComplete: 'email', placeholder: 'toi@exemple.fr' })}
        <div>
          <label htmlFor="password" className={LIBELLE_COMPTE}>
            Mot de passe <span className="font-normal text-ink-mute">({MOT_DE_PASSE_MIN} caractères au moins)</span>
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPwd ? 'text' : 'password'}
              required
              minLength={MOT_DE_PASSE_MIN}
              autoComplete="new-password"
              className={`${CHAMP_COMPTE} pr-14`}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
            <button
              type="button"
              onClick={() => setShowPwd(!showPwd)}
              aria-label={showPwd ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center"
            >
              {showPwd ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
        </div>
        <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-[15px] leading-snug">
          <input
            type="checkbox"
            className="h-6 w-6 flex-none accent-ink"
            checked={form.acceptsMarketing}
            onChange={(e) => setForm({ ...form, acceptsMarketing: e.target.checked })}
          />
          Je veux recevoir les offres et les nouvelles de BodyStart par e-mail.
        </label>
        <button type="submit" disabled={loading} className="bouton w-full">
          {loading ? 'Création…' : 'Créer mon compte'}
        </button>
      </form>
      <p className="mt-5">
        Déjà un compte&nbsp;?{' '}
        <Link href="/login" className="font-[650] underline underline-offset-[3px]">
          Connecte-toi
        </Link>
      </p>
    </CadreConnexion>
  )
}
