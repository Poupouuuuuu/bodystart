'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'

const ERREURS: Record<string, string> = {
  invalid_body: 'Vérifie l’e-mail.',
  email_used: 'Cet e-mail est déjà celui d’une autre cagnotte.',
  unauthorized: 'Reconnecte-toi à la caisse.',
}

/**
 * Relie la cagnotte affichée au compte en ligne du client, présent au comptoir :
 * en ligne, un numéro déjà connu est refusé (/api/loyalty/me/enroll).
 */
export default function RelierCompte({ customerId }: { customerId: string }) {
  const [email, setEmail] = useState('')
  const [etat, setEtat] = useState<'pret' | 'envoi' | 'fait'>('pret')
  const [erreur, setErreur] = useState<string | null>(null)

  async function relier(e: React.FormEvent) {
    e.preventDefault()
    setErreur(null)
    setEtat('envoi')
    try {
      const res = await fetch('/api/loyalty/staff/relier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerId, email }),
      })
      if (res.ok) return setEtat('fait')
      const json = await res.json().catch(() => ({}))
      setErreur(ERREURS[json.error] ?? 'Ça n’a pas marché. Réessaie.')
    } catch {
      setErreur('Problème réseau. Réessaie.')
    }
    setEtat('pret')
  }

  return (
    <details className="mt-8 border-t border-white/10 pt-5 text-white">
      <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-semibold text-white/80">
        Relier à son compte en ligne
      </summary>
      {etat === 'fait' ? (
        <p role="status" className="mt-3 text-sm text-white/80">
          C’est fait. Le client se connecte sur le site avec cet e-mail et retrouve sa cagnotte.
        </p>
      ) : (
        <form onSubmit={relier} className="mt-3 space-y-3">
          <label htmlFor="relier-email" className="block text-sm text-white/60">
            E-mail de son compte sur le site. Vérifie d’abord que c’est bien son numéro.
          </label>
          <input
            id="relier-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-4 text-lg bg-white/10 border-2 border-white/20 rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-white"
            placeholder="marie@example.com"
          />
          {erreur && (
            <p role="alert" className="p-4 rounded-xl bg-rose-500/20 border border-rose-500 text-rose-100 text-sm">
              {erreur}
            </p>
          )}
          <button
            type="submit"
            disabled={etat === 'envoi' || !email.trim()}
            className="w-full py-4 border-2 border-white/40 text-white font-bold rounded-2xl hover:bg-white/10 disabled:opacity-30 transition-colors inline-flex items-center justify-center gap-2"
          >
            {etat === 'envoi' && <Loader2 className="w-5 h-5 animate-spin" />}
            Relier
          </button>
        </form>
      )}
    </details>
  )
}
