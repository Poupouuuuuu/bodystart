'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { Loader2, Save } from 'lucide-react'
import { useCustomer } from '@/context/CustomerContext'
import { getStoredToken, updateCustomer, type Customer } from '@/lib/shopify/customer'
import { toast } from '@/lib/toast'
import { CONNEXION_PAR_CODE } from '@/lib/connexion-code/config'
import { modifierNom } from '@/lib/connexion-code/navigateur'

// PhoneField embarque libphonenumber-js (~116 Ko) : chargé seulement ici.
const PhoneField = dynamic(() => import('@/components/ui/PhoneField'), {
  ssr: false,
  loading: () => <div className="h-[50px] animate-pulse rounded-bouton bg-sage" aria-hidden="true" />,
})

const CHAMP = 'w-full px-4 py-3 rounded-bouton border border-contour text-[16px] text-ink bg-white focus:outline-none focus:border-ink focus:ring-1 focus:ring-ink'

/** Connexion par code : Shopify ne laisse changer que le prénom et le nom. */
function CoordonneesParCode({ customer }: { customer: Customer }) {
  const { refreshCustomer } = useCustomer()
  const [nom, setNom] = useState({ firstName: customer.firstName, lastName: customer.lastName })
  const [envoi, setEnvoi] = useState(false)

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault()
    setEnvoi(true)
    const { errors } = await modifierNom(nom)
    if (errors.length) toast.error(errors[0].message)
    else {
      await refreshCustomer()
      toast.success('Profil mis à jour !')
    }
    setEnvoi(false)
  }

  return (
    <div className="space-y-5">
      <h1 className="text-[clamp(34px,4.4vw,56px)]">Mes coordonnées</h1>
      <form onSubmit={enregistrer} className="space-y-5 rounded-carte border border-contour bg-white p-5 md:p-8">
        <div className="grid gap-4 min-[521px]:grid-cols-2">
          <div>
            <label htmlFor="prenom" className="mb-2 block text-[15px] font-semibold">
              Prénom
            </label>
            <input id="prenom" autoComplete="given-name" maxLength={80} className={CHAMP} value={nom.firstName} onChange={(e) => setNom({ ...nom, firstName: e.target.value })} />
          </div>
          <div>
            <label htmlFor="nom" className="mb-2 block text-[15px] font-semibold">
              Nom
            </label>
            <input id="nom" autoComplete="family-name" maxLength={80} className={CHAMP} value={nom.lastName} onChange={(e) => setNom({ ...nom, lastName: e.target.value })} />
          </div>
        </div>
        <button type="submit" disabled={envoi} className="bouton">
          {envoi ? 'Un instant…' : 'Enregistrer'}
        </button>
      </form>
      <div className="rounded-carte border border-contour bg-white p-5 md:p-8">
        <dl className="space-y-3">
          <div>
            <dt className="text-[15px] font-semibold">E-mail</dt>
            <dd className="break-words">{customer.email}</dd>
          </div>
          {customer.phone && (
            <div>
              <dt className="text-[15px] font-semibold">Téléphone</dt>
              <dd>{customer.phone}</dd>
            </div>
          )}
        </dl>
        <p className="mt-4 text-[15px] text-ink-mute">
          Ton code de connexion arrive à cette adresse. Pour changer d&apos;e-mail ou de téléphone, appelle-nous au 07&nbsp;61&nbsp;84&nbsp;75&nbsp;80.
        </p>
      </div>
    </div>
  )
}

export default function CoordonneesCompte({ customer }: { customer: Customer }) {
  return CONNEXION_PAR_CODE ? <CoordonneesParCode customer={customer} /> : <CoordonneesParMotDePasse customer={customer} />
}

function CoordonneesParMotDePasse({ customer }: { customer: Customer }) {
  const { refreshCustomer } = useCustomer()
  const [form, setForm] = useState({ firstName: customer.firstName ?? '', lastName: customer.lastName ?? '', email: customer.email ?? '', phone: customer.phone ?? '' })
  const [phoneValid, setPhoneValid] = useState(true)
  const [saving, setSaving] = useState(false)
  const inputClass = "w-full px-4 py-3 rounded-bouton border border-contour text-[16px] text-ink bg-white focus:outline-none focus:border-ink focus:ring-1 focus:ring-ink placeholder:text-ink-mute transition-colors"
  const labelClass = "mb-2 block text-[15px] font-semibold"

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!phoneValid) { toast.error('Numéro de téléphone invalide.'); return }
    const token = getStoredToken()
    if (!token) return
    setSaving(true)
    // form.phone est déjà en E.164 (ou '') grâce à PhoneField ; updateCustomer
    // l'omet s'il est vide (téléphone optionnel) → plus de "phone can't be blank".
    const { success, errors } = await updateCustomer(token, form)
    if (success) {
      await refreshCustomer()
      toast.success('Profil mis à jour !')
      // Synchronise le numéro côté cagnotte (UN seul numéro par client).
      try {
        const res = await fetch('/api/loyalty/me/phone', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ phone: form.phone }),
        })
        if (res.status === 409) toast.error("On ne peut pas changer le numéro de ta cagnotte en ligne. Passe nous voir en boutique, on s'en occupe.")
      } catch {
        // non bloquant
      }
    } else {
      toast.error(errors[0]?.message ?? 'Erreur lors de la mise à jour')
    }
    setSaving(false)
  }

  return (
    <div className="space-y-5">
      <h1 className="text-[clamp(34px,4.4vw,56px)]">Mes coordonnées</h1>
      <div className="bg-white rounded-2xl border border-spruce/10 p-5 md:p-8">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div><label className={labelClass}>Prénom</label><input type="text" className={inputClass} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></div>
            <div><label className={labelClass}>Nom</label><input type="text" className={inputClass} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></div>
          </div>
          <div><label className={labelClass}>Email</label><input type="email" className={inputClass} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><label className={labelClass}>Téléphone <span className="font-medium text-ink-mute">(optionnel)</span></label><PhoneField value={form.phone} onChange={(e164, valid) => { setForm((f) => ({ ...f, phone: e164 })); setPhoneValid(valid) }} inputClassName={inputClass} /></div>
          <div className="pt-2">
            <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-fresh text-white text-[14px] font-semibold rounded-full hover:bg-fresh-deep transition-colors disabled:opacity-60">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Sauvegarde…' : 'Sauvegarder'}
            </button>
          </div>
        </form>
      </div>
      <div className="bg-white rounded-2xl border border-spruce/10 p-5 md:p-8">
        <h2 className="mb-4 text-[24px]">Mot de passe</h2>
        <Link href="/forgot-password" className="inline-flex items-center gap-2 px-6 py-3 border border-spruce text-spruce text-[14px] font-semibold rounded-full hover:bg-spruce/5 transition-all">
          Changer mon mot de passe
        </Link>
      </div>
    </div>
  )
}
