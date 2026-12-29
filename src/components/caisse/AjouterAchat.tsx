'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { formatPrice } from '@/lib/utils'

// PhoneField embarque libphonenumber-js (~116 Ko) : chargé seulement ici.
const PhoneField = dynamic(() => import('@/components/ui/PhoneField'), {
  ssr: false,
  loading: () => <div className="h-[54px] animate-pulse rounded-bouton bg-white" aria-hidden="true" />,
})

const COMPTOIR = 'Donne ton numéro au comptoir\u00a0: on l’ajoute pour toi.'
const ERREURS: Record<string, string> = {
  prenom: 'Écris ton prénom.',
  mobile_vide: 'Écris ton numéro de mobile.',
  mobile: 'Ce numéro ne passe pas. Vérifie-le.',
  montant: 'Écris le montant que tu viens de payer, par exemple 34,90.',
  email: 'Cet e-mail ne passe pas. Vérifie-le, ou laisse la case vide.',
  limite: `Limite atteinte sur cette page\u00a0: un achat par jour, 3 achats en 30\u00a0jours. ${COMPTOIR}`,
  introuvable: `On ne retrouve pas cet achat. Vérifie le montant. S’il est bon, donne ton numéro au comptoir\u00a0: on l’ajoute pour toi.`,
  trop_d_essais: `Trop d’essais. ${COMPTOIR}`,
  fermee: `Cette page est fermée pour le moment. ${COMPTOIR}`,
  indisponible: `Ça n’a pas marché. Réessaye dans un instant, ou donne ton numéro au comptoir.`,
}
const CHAMP = 'h-[54px] w-full rounded-bouton border border-ink-mute bg-white px-4 text-[17px] text-ink placeholder:text-ink-mute'
/** « +33639980001 » devient « 06 39 98 00 01 » ; un numéro étranger reste tel quel. */
const lisible = (e164: string) => (/^\+33\d{9}$/.test(e164) ? `0${e164.slice(3)}`.replace(/(\d\d)(?=\d)/g, '$1\u00a0') : e164)
const euros = (cents: number) => formatPrice({ amount: String(cents / 100), currencyCode: 'EUR' })

type Fini = { deja: true } | { deja: false; gainCents: number; bonusCents: number; vente: string | null }

/**
 * « Ajoute cet achat à ta cagnotte » : prénom, mobile, montant payé, e-mail si le
 * client veut la voir en ligne. L'écran de fin est le même que le mobile ou
 * l'e-mail soient déjà connus ou non : il ne dit rien sur un autre compte.
 */
export default function AjouterAchat({ ouverte }: { ouverte: boolean }) {
  const [prenom, setPrenom] = useState('')
  const [mobile, setMobile] = useState('')
  const [valide, setValide] = useState(true)
  const [montant, setMontant] = useState('')
  const [email, setEmail] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [fini, setFini] = useState<Fini | null>(null)
  const titre = useRef<HTMLHeadingElement>(null)
  const alerte = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (fini) titre.current?.focus()
  }, [fini])
  // Le bandeau des cookies peut couvrir le bas de l'écran.
  useEffect(() => {
    if (erreur) alerte.current?.scrollIntoView?.({ block: 'center' })
  }, [erreur, envoi])

  async function envoyer(e: React.FormEvent) {
    e.preventDefault()
    if (envoi) return
    const manque = !prenom.trim() ? 'prenom' : !valide ? 'mobile' : !mobile ? 'mobile_vide' : !/^\d{1,5}([.,]\d{1,2})?\s?€?$/.test(montant.trim()) ? 'montant' : email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'email' : null
    if (manque) return setErreur(ERREURS[manque])
    setErreur(null)
    setEnvoi(true)
    try {
      const res = await fetch('/api/caisse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prenom, mobile, montant, email: email.trim() }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string; gainCents?: number; bonusCents?: number; vente?: string }
      if (res.ok) setFini({ deja: false, gainCents: json.gainCents ?? 0, bonusCents: json.bonusCents ?? 0, vente: json.vente ?? null })
      else if (json.error === 'deja') setFini({ deja: true })
      else setErreur(ERREURS[json.error ?? ''] ?? ERREURS.indisponible)
    } catch {
      setErreur('Pas de réseau. Réessaye.')
    } finally {
      setEnvoi(false)
    }
  }

  const total = fini && !fini.deja ? fini.gainCents + fini.bonusCents : 0
  return (
    <section className="mx-4 self-center rounded-bloc bg-sage px-5 py-6 max-[559px]:self-stretch min-[560px]:w-[520px] min-[560px]:px-9 min-[560px]:py-9">
      {!ouverte ? (
        <>
          <h1 className="text-[clamp(30px,8vw,42px)] leading-[1.05]">Ajoute cet achat à ta cagnotte</h1>
          <p className="mt-4 text-[18px]">{ERREURS.fermee}</p>
        </>
      ) : fini ? (
        <div>
          <h1 ref={titre} tabIndex={-1} className="text-[clamp(30px,8vw,42px)] leading-[1.05] outline-none">
            {fini.deja ? 'C’est déjà dans ta cagnotte' : 'C’est ajouté à ta cagnotte'}
          </h1>
          {fini.deja ? (
            <p className="mt-4 text-[18px]">Cet achat est déjà compté, tu n’as rien à faire.</p>
          ) : total > 0 ? (
            <>
              <p className="mt-6 text-[clamp(56px,17vw,84px)] font-[650] leading-none">+{euros(total)}</p>
              {fini.bonusCents > 0 && (
                <p className="mt-3 text-[17px]">
                  {euros(fini.gainCents)} sur cet achat et {euros(fini.bonusCents)} de bonus.
                </p>
              )}
            </>
          ) : (
            <p className="mt-4 text-[18px]">Cet achat ne rapporte rien&nbsp;: les cartes cadeaux ne comptent pas.</p>
          )}
          {!fini.deja && (
            <p className="mt-6 text-[18px]">
              {fini.vente && <>Vente {fini.vente}, </>}
              {fini.vente ? 'ajoutée' : 'Ajouté'} au <strong className="whitespace-nowrap">{lisible(mobile)}</strong>. Ce n’est pas ton numéro&nbsp;? Dis-le au
              comptoir.
            </p>
          )}
          {!fini.deja && email.trim() && (
            <div className="mt-5 rounded-bouton bg-white px-4 py-4 text-[17px]">
              <p>
                Pour voir ta cagnotte en ligne&nbsp;: connecte-toi avec <strong className="break-all">{email.trim()}</strong>, puis entre ce même mobile.
              </p>
              <Link href="/account" className="bouton bouton-achat survol-achat mt-4 w-full">
                Me connecter
              </Link>
              <p className="mt-4 text-[15px] text-ink-mute">
                Tu avais déjà une cagnotte, avec ce numéro ou un autre&nbsp;? Dis-le au comptoir.
              </p>
            </div>
          )}
          <p className="mt-4 text-[18px]">La prochaine fois, donne ton numéro en caisse.</p>
          <Link href="/cagnotte" className="mt-3 inline-flex min-h-[44px] items-center text-[16px] underline underline-offset-[3px]">
            Comment marche la cagnotte
          </Link>
        </div>
      ) : (
        <form onSubmit={envoyer} noValidate className="space-y-3.5">
          <h1 className="text-[clamp(30px,8vw,42px)] leading-[1.05]">Ajoute cet achat à ta cagnotte</h1>
          <p className="text-[17px]">
            Tu viens de payer&nbsp;? Fais-le tout de suite, ça marche pendant 30&nbsp;minutes. +3&nbsp;€ dans ta cagnotte au premier achat.
          </p>
          <div>
            <label htmlFor="caisse-prenom" className="mb-2 block text-[15px] font-semibold">
              Ton prénom
            </label>
            <input id="caisse-prenom" value={prenom} onChange={(e) => setPrenom(e.target.value)} maxLength={40} autoComplete="given-name" autoCapitalize="words" className={CHAMP} />
          </div>
          <div>
            <label htmlFor="caisse-mobile" className="mb-2 block text-[15px] font-semibold">
              Ton mobile
            </label>
            <PhoneField
              id="caisse-mobile"
              value=""
              onChange={(e164, ok) => {
                setMobile(e164)
                setValide(ok)
              }}
              inputClassName={CHAMP}
            />
          </div>
          <div>
            <label htmlFor="caisse-montant" className="mb-2 block text-[15px] font-semibold">
              Le montant que tu viens de payer
            </label>
            <input id="caisse-montant" value={montant} onChange={(e) => setMontant(e.target.value)} maxLength={9} inputMode="decimal" autoComplete="off" placeholder="34,90" className={CHAMP} />
          </div>
          <div>
            <label htmlFor="caisse-email" className="mb-2 block text-[15px] font-semibold">
              Ton e-mail <span className="font-normal text-ink-mute">(facultatif, pour voir ta cagnotte sur le site)</span>
            </label>
            <input id="caisse-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} className={CHAMP} />
          </div>
          {erreur && (
            <p ref={alerte} role="alert" className="rounded-bouton bg-white px-4 py-3 text-[16px] font-medium text-terracotta">
              {erreur}
            </p>
          )}
          <button type="submit" aria-busy={envoi} className="bouton bouton-achat survol-achat w-full">
            {envoi ? 'On cherche ton achat…' : 'Ajouter à ma cagnotte'}
          </button>
          <p role="status" className="text-[16px] font-medium empty:hidden">
            {envoi && 'Garde cette page ouverte, ça peut prendre 15\u00a0secondes.'}
          </p>
          {/* Même texte que l'affichette du comptoir (Gestion, 23/12/2026). */}
          <p className="text-[14px] leading-[1.45] text-ink-mute">
            En donnant ton numéro, tu acceptes qu’on garde tes achats pour ta cagnotte, jusqu’à 3&nbsp;ans après le dernier. Ton e-mail sert
            seulement à la retrouver en ligne. Pas de pub par SMS ni par e-mail sans ton accord. Pour arrêter&nbsp;: dis-le-nous ou écris à{' '}
            <a href="mailto:contact@bodystart-nutrition.fr" className="underline underline-offset-2">
              contact@bodystart-nutrition.fr
            </a>
            . Détails&nbsp;:{' '}
            <Link href="/confidentialite" className="underline underline-offset-2">
              bodystart-nutrition.fr/confidentialite
            </Link>
          </p>
        </form>
      )}
    </section>
  )
}
