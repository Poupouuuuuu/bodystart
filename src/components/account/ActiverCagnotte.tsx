'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { useCustomer } from '@/context/CustomerContext'
import { readReferralCookie } from '@/components/marketing/ReferralCapture'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { toast } from '@/lib/toast'

// PhoneField embarque libphonenumber-js (~116 Ko) : chargé seulement ici.
const PhoneField = dynamic(() => import('@/components/ui/PhoneField'), {
  ssr: false,
  loading: () => <div className="h-[54px] animate-pulse rounded-bouton bg-white/20" aria-hidden="true" />,
})

const ERREURS: Record<string, string> = {
  invalid_phone: 'Numéro invalide. Vérifie le format.',
  code_parrain: "Ce code n'existe pas. Vérifie-le avec ton pote, ou laisse la case vide.",
  phone_refused: "On ne peut pas activer ta cagnotte avec ce numéro en ligne. Passe nous voir en boutique, on s'en occupe.",
  ticket_refused: "Ça ne correspond pas. Vérifie ton numéro, celui du ticket et le montant payé.",
  ticket_invalide: 'Vérifie le numéro du ticket et le montant.',
}

const CHAMP = 'h-[54px] w-full rounded-bouton border border-white bg-white px-4 text-[17px] text-ink placeholder:text-ink-mute'

/** Activation : le numéro et l'accord, sur le fond noir de la carte. */
export default function ActiverCagnotte({ onActivee }: { onActivee: () => void }) {
  const { customer } = useCustomer()
  const numeroProfil = customer?.phone ?? ''
  const [phone, setPhone] = useState(numeroProfil)
  const [valide, setValide] = useState(true)
  const [accord, setAccord] = useState(false)
  const [parrain, setParrain] = useState('')
  /** Numéro déjà connu en boutique : le dernier ticket prouve que c'est le sien. */
  const [avecTicket, setAvecTicket] = useState(false)
  const [ticket, setTicket] = useState('')
  const [montant, setMontant] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function activer(e: React.FormEvent) {
    e.preventDefault()
    if (envoi) return
    if (!phone || !valide) return setErreur('Entre un numéro de téléphone valide.')
    if (!accord) return setErreur('Coche la case pour activer ta cagnotte.')
    if (avecTicket && (!ticket.trim() || !montant.trim())) return setErreur('Recopie le numéro du ticket et le montant payé.')
    setErreur(null)
    setEnvoi(true)
    try {
      const res = await fetch(avecTicket ? '/api/loyalty/me/ticket' : '/api/loyalty/me/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        // Code parrain gardé 60 jours (?parrain=) : crée le lien avec le parrain.
        body: JSON.stringify(
          avecTicket
            ? { phone, accord, ticket, montant }
            : { phone, accord, referredByCode: parrain.trim().toUpperCase() || readReferralCookie(), codeSaisi: !!parrain.trim() }
        ),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string; commandesAjoutees?: number; retrouvee?: boolean }
      if (CAGNOTTE_OUVERTE && json.error === 'phone_refused') return setAvecTicket(true)
      if (!res.ok) {
        setErreur(res.status === 429 ? "Trop d'essais. Réessaye dans quelques minutes." : (ERREURS[json.error ?? ''] ?? 'Ça n’a pas marché. Réessaye dans un instant.'))
        return
      }
      const n = json.commandesAjoutees ?? 0
      const recentes = n === 0 ? '' : n === 1 ? ', ta commande récente est ajoutée' : `, tes ${n} commandes récentes sont ajoutées`
      toast.success(`Ta cagnotte est ${avecTicket || json.retrouvee ? 'retrouvée' : 'activée'}${recentes}`)
      onActivee()
    } catch {
      setErreur('Pas de réseau. Réessaye.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <form onSubmit={activer} noValidate className="max-w-[460px] space-y-4">
      <h2 id="titre-cagnotte" className="text-[clamp(32px,3.8vw,50px)]">
        {avecTicket ? 'Retrouve ta cagnotte' : 'Active ta cagnotte'}
      </h2>
      <p>
        {avecTicket
          ? 'Tu as déjà acheté en boutique avec ce numéro\u00a0? Recopie ton dernier ticket pour retrouver ta cagnotte. Tu l’as ouverte avec le QR code du comptoir\u00a0? Prends le numéro de vente affiché ce jour-là.'
          : CAGNOTTE_OUVERTE
          ? 'Ton numéro de téléphone devient ta carte, sur le site et au comptoir. Ton premier achat te rapporte 3\u00a0€ en plus. Tu as déjà ajouté un achat au comptoir\u00a0? Entre le même mobile.'
          : 'Ton numéro de téléphone sert à retrouver ta cagnotte.'}
      </p>
      <div>
        <label htmlFor="cagnotte-tel" className="mb-2 block text-[15px] font-semibold">
          Ton numéro de mobile
        </label>
        <PhoneField
          id="cagnotte-tel"
          value={numeroProfil}
          onChange={(e164, ok) => {
            setPhone(e164)
            setValide(ok)
          }}
          inputClassName={CHAMP}
        />
      </div>
      {avecTicket && (
        <div className="grid gap-4 min-[481px]:grid-cols-2">
          <div>
            <label htmlFor="cagnotte-ticket" className="mb-2 block text-[15px] font-semibold">
              Numéro du ticket
            </label>
            <input id="cagnotte-ticket" value={ticket} onChange={(e) => setTicket(e.target.value)} maxLength={10} inputMode="numeric" autoComplete="off" placeholder="#1234" className={CHAMP} />
          </div>
          <div>
            <label htmlFor="cagnotte-montant" className="mb-2 block text-[15px] font-semibold">
              Montant payé
            </label>
            <input id="cagnotte-montant" value={montant} onChange={(e) => setMontant(e.target.value)} maxLength={9} inputMode="decimal" autoComplete="off" placeholder="45,00" className={CHAMP} />
          </div>
          <p className="text-[15px] text-[#dedcd7] min-[481px]:col-span-2">Ticket perdu{'\u00a0'}? Passe nous voir en boutique, on s&apos;en occupe.</p>
        </div>
      )}
      {CAGNOTTE_OUVERTE && !avecTicket && (
        <div>
          <label htmlFor="cagnotte-parrain" className="mb-2 block text-[15px] font-semibold">
            Code d&apos;un pote <span className="font-normal text-[#c9c7c2]">(facultatif, avant ton premier achat)</span>
          </label>
          <input
            id="cagnotte-parrain"
            value={parrain}
            onChange={(e) => setParrain(e.target.value)}
            maxLength={12}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="BS-XXXXX"
            className={CHAMP}
          />
        </div>
      )}
      <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-[15px] leading-[1.45] text-[#dedcd7]">
        <input type="checkbox" checked={accord} onChange={(e) => setAccord(e.target.checked)} className="mt-0.5 h-6 w-6 flex-none accent-white" />
        J&apos;accepte que mes achats soient enregistrés pour calculer ma cagnotte.
      </label>
      {erreur && (
        <p role="alert" className="rounded-bouton bg-white px-4 py-3 text-[15px] font-medium text-terracotta">
          {erreur}
        </p>
      )}
      <button type="submit" aria-busy={envoi} className="bouton bouton-blanc max-[480px]:w-full">
        {envoi ? 'Un instant…' : avecTicket ? 'Retrouver ma cagnotte' : 'Activer ma cagnotte'}
      </button>
    </form>
  )
}
