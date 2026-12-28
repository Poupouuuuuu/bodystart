'use client'

import { useState } from 'react'
import Link from 'next/link'
import { MESSAGES_NEWSLETTER, messageErreurInscription, messageSucces } from '@/lib/newsletter-inscription'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Inscription aux e-mails, en bas de page : aucun code promis (24/12/2026). */
export default function InscriptionEmails() {
  const [email, setEmail] = useState('')
  const [etat, setEtat] = useState<'saisie' | 'envoi' | 'fait'>('saisie')
  const [message, setMessage] = useState<string | null>(null)

  async function envoyer(e: React.FormEvent) {
    e.preventDefault()
    if (etat === 'envoi') return
    const valeur = email.trim().toLowerCase()
    if (!EMAIL_RE.test(valeur)) {
      setMessage(MESSAGES_NEWSLETTER.emailInvalide)
      return
    }
    setEtat('envoi')
    setMessage(null)
    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: valeur }),
      })
      const json = await res.json().catch(() => null)
      setEtat(res.ok ? 'fait' : 'saisie')
      setMessage(res.ok ? messageSucces(json?.status) : messageErreurInscription(res.status))
    } catch {
      setEtat('saisie')
      setMessage(MESSAGES_NEWSLETTER.panne)
    }
  }

  return (
    <div className="min-w-0">
      {etat !== 'fait' && (
        <form onSubmit={envoyer} noValidate>
          <label htmlFor="email-pied" className="block font-semibold">
            Nos nouveautés par e-mail
          </label>
          <span className="mt-2 flex max-w-md gap-2">
            <input
              id="email-pied"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setMessage(null)
              }}
              placeholder="ton@email.fr"
              aria-invalid={etat === 'saisie' && message !== null}
              aria-describedby="email-pied-message"
              className="h-11 min-w-0 flex-1 rounded-bouton border border-contour bg-white px-3 text-[16px] focus:border-ink focus:outline-none md:text-[15px]"
            />
            <button type="submit" aria-busy={etat === 'envoi'} className="h-11 shrink-0 rounded-bouton border border-ink px-4 font-semibold hover:bg-ink hover:text-white">
              {etat === 'envoi' ? 'Un instant…' : 'M’inscrire'}
            </button>
          </span>
          <span className="mt-2 block max-w-md text-[13px] leading-snug text-ink-mute">
            En t&apos;inscrivant, tu acceptes de recevoir nos e-mails. Tu peux te désinscrire à tout moment.{' '}
            <Link href="/confidentialite" className="underline underline-offset-2">
              En savoir plus
            </Link>
          </span>
        </form>
      )}
      <p id="email-pied-message" role="status" className="mt-1 text-[14px] font-semibold empty:hidden">
        {message}
      </p>
    </div>
  )
}
