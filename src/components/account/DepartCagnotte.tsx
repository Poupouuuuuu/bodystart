'use client'

import { useState } from 'react'
import { toast } from '@/lib/toast'
import { formatPrice } from '@/lib/utils'

const eur = (cents: number) => formatPrice({ amount: (cents / 100).toFixed(2), currencyCode: 'EUR' })
const CHEMIN = '/api/loyalty/admin/depart'

/** Retirer un client du programme, à sa demande : on montre d'abord ce qu'il perd. */
export default function DepartCagnotte() {
  const [telephone, setTelephone] = useState('')
  const [client, setClient] = useState<{ prenom: string; soldeCents: number } | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  async function demander(e: React.FormEvent) {
    e.preventDefault()
    setEnvoi(true)
    setMessage(null)
    const res = await fetch(`${CHEMIN}?telephone=${encodeURIComponent(telephone)}`, { cache: 'no-store' }).catch(() => null)
    if (res?.ok) setClient(await res.json())
    else setMessage(res?.status === 404 ? 'Aucune cagnotte à ce numéro.' : 'Ça n’a pas marché. Réessaie dans un instant.')
    setEnvoi(false)
  }

  async function confirmer() {
    setEnvoi(true)
    const res = await fetch(CHEMIN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ telephone }) }).catch(() => null)
    if (res?.ok) {
      toast.success('Client retiré du programme')
      setTelephone('')
      setClient(null)
    } else setMessage(res?.status === 409 ? 'C’est un partenaire : arrête d’abord son code, dans la rubrique Partenaires.' : 'Rien n’a été effacé. Réessaie dans un instant.')
    setEnvoi(false)
  }

  return (
    <section aria-labelledby="titre-depart" className="mb-10 rounded-carte border border-contour bg-white p-5 md:p-7">
      <h2 id="titre-depart" className="mb-2 text-[clamp(25px,2.7vw,36px)]">
        Retirer un client
      </h2>
      <p className="mb-4 max-w-[60ch] text-ink-mute">À sa demande seulement. Son numéro, son nom et son e-mail sont effacés, sa cagnotte est perdue.</p>
      {client ? (
        <div>
          <p className="mb-4 font-[650]">
            {client.prenom || 'Client sans prénom'}, {telephone} : {eur(client.soldeCents)} de cagnotte seront perdus. C&apos;est définitif.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={confirmer} disabled={envoi} className="bouton">
              {envoi ? 'Un instant…' : 'Effacer ce client'}
            </button>
            <button type="button" onClick={() => setClient(null)} disabled={envoi} className="bouton bouton-clair">
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={demander} className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="depart-tel" className="mb-2 block text-[15px] font-semibold">
              Son numéro
            </label>
            <input
              id="depart-tel"
              type="tel"
              required
              autoComplete="off"
              value={telephone}
              onChange={(e) => setTelephone(e.target.value)}
              className="h-[54px] w-[240px] rounded-bouton border border-ink-mute bg-white px-4 text-[17px]"
            />
          </div>
          <button type="submit" disabled={envoi} className="bouton bouton-clair">
            Chercher
          </button>
        </form>
      )}
      {message && (
        <p role="alert" className="mt-3 font-medium text-terracotta">
          {message}
        </p>
      )}
    </section>
  )
}
