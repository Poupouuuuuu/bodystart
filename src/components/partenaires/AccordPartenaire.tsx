'use client'

import Link from 'next/link'
import { useState } from 'react'
import { accord, VERSION_ACCORD } from '@/lib/partenaires/accord'
import { fixe } from '@/components/marketing/PageProgramme'
import ChampAdresse from '@/components/ui/ChampAdresse'
import { Case, CHAMP, Champ } from './champs'

const PANNE = "L'accord n'est pas enregistré et ton code n'est pas actif. Réessaie dans un instant."
const ERREURS: Record<string, string> = {
  champs: 'Il manque ton nom, ou le SIRET n’a pas 14 chiffres. Relis le formulaire.',
  code_pris: 'Ton code vient d’être pris par quelqu’un d’autre. Appelle-nous au 07 61 84 75 80, on t’en choisit un autre.',
  introuvable: 'Ton code est déjà actif, ou ta fiche a changé. Recharge la page.',
  cagnotte: 'Active d’abord ta cagnotte : ta commission y est versée.',
}

const national = (e164: string | null) => (e164 ?? '').replace(/^\+33/, '0')

/**
 * L'accord en entier, complété au fil de la saisie, puis la case. Le code
 * s'active juste après. Pas encore de cagnotte : elle s'ouvre du même geste,
 * avec le mobile donné dans la demande.
 */
export default function AccordPartenaire({
  code,
  email,
  telephone,
  cagnotte,
  onAccepte,
}: {
  code: string
  email: string
  telephone: string | null
  cagnotte: boolean
  onAccepte: () => Promise<void>
}) {
  const [c, setC] = useState({ nom: '', adresse: '', pays: 'France', siret: '' })
  const [mobile, setMobile] = useState(national(telephone))
  const [ouverte, setOuverte] = useState(cagnotte)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  /** Numéro déjà connu en boutique : la cagnotte se retrouve avec un ticket. */
  const [aRetrouver, setARetrouver] = useState(false)
  const champ = (nom: keyof typeof c) => ({ value: c[nom], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setC({ ...c, [nom]: e.target.value }) })

  const poster = (chemin: string, corps: object) =>
    fetch(chemin, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }).catch(() => null)
  const raison = async (res: Response | null) => ((await res?.json().catch(() => null)) as { error?: string } | null)?.error ?? ''

  async function accepter(e: React.FormEvent) {
    e.preventDefault()
    setEnvoi(true)
    setErreur(null)
    if (!ouverte) {
      const res = await poster('/api/loyalty/me/enroll', { phone: mobile, accord: true })
      const pourquoi = res?.ok ? '' : await raison(res)
      if (!res?.ok && pourquoi !== 'already_enrolled') {
        setARetrouver(pourquoi === 'phone_refused')
        if (pourquoi !== 'phone_refused') setErreur(pourquoi === 'invalid_phone' ? 'Ce numéro de mobile n’est pas valide.' : PANNE)
        return setEnvoi(false)
      }
      setOuverte(true)
    }
    const res = await poster('/api/partenaires/moi', { ...c, accepte: true, version: VERSION_ACCORD })
    if (res?.ok) {
      await onAccepte()
      return window.scrollTo({ top: 0 })
    }
    setErreur(ERREURS[await raison(res)] ?? PANNE)
    setEnvoi(false)
  }

  return (
    <form onSubmit={accepter}>
      <h1 className="mb-4 text-[clamp(34px,4.4vw,58px)]">Ton code est prêt : {code}</h1>
      <p className="mb-6 max-w-[60ch] text-[18px]">Écris ton nom, lis l&apos;accord et accepte-le. Ton code s&apos;active juste après.</p>
      <div className="grid max-w-[760px] gap-x-5 gap-y-4 min-[701px]:grid-cols-2">
        <Champ id="nom" label="Nom et prénom" required minLength={3} maxLength={120} autoComplete="name" {...champ('nom')} />
        {!ouverte && (
          <Champ
            id="mobile"
            label="Ton mobile"
            type="tel"
            required
            maxLength={32}
            autoComplete="tel"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            aide="Ta cagnotte s'ouvre en même temps, avec ce numéro : ta commission y arrive."
          />
        )}
      </div>
      <details className="mt-4 max-w-[760px]">
        <summary className="inline-flex min-h-[44px] cursor-pointer items-center underline underline-offset-[3px]">Tu as une entreprise{'\u00a0'}?</summary>
        <p className="mb-3 mt-1 text-ink-mute">Écris sa raison sociale à la place de ton nom. Le reste est facultatif.</p>
        <div className="grid gap-x-5 gap-y-4 min-[701px]:grid-cols-2">
          <div>
            <label htmlFor="adresse" className="mb-2 block text-[15px] font-semibold">
              Adresse postale
            </label>
            <ChampAdresse
              id="adresse"
              name="adresse"
              maxLength={240}
              autoComplete="off"
              className={CHAMP}
              value={c.adresse}
              onSaisie={(adresse) => setC((x) => ({ ...x, adresse }))}
              onChoix={(a) => setC((x) => ({ ...x, adresse: `${a.rue}, ${a.codePostal} ${a.ville}` }))}
            />
          </div>
          <Champ id="pays" label="Pays où tu paies tes impôts" maxLength={60} autoComplete="country-name" {...champ('pays')} />
          <Champ id="siret" label="SIRET" inputMode="numeric" maxLength={20} autoComplete="off" {...champ('siret')} />
        </div>
      </details>

      <section aria-labelledby="titre-accord" className="mt-8 rounded-carte border border-contour bg-white p-[clamp(18px,3vw,40px)]">
        <h2 id="titre-accord" className="mb-5 text-[clamp(25px,2.7vw,36px)]">
          Accord de partenariat
        </h2>
        {accord({ nom: c.nom.trim() || '[nom]', adresse: c.adresse.trim() || null, pays: c.pays.trim() || 'France', siret: c.siret.trim() || null, email, code }).map((s) => (
          <div key={s.titre} className="mb-5">
            <h3 className="mb-2 font-sans text-[18px] font-[650]">{s.titre}</h3>
            <ul className="space-y-2">
              {s.lignes.map((l, i) => (
                <li key={i} className="max-w-[72ch] break-words">
                  {fixe(l)}
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p className="text-[14.5px] text-ink-mute">Version {VERSION_ACCORD}. La date et l&apos;heure de ton accord sont ajoutées à la fin. Tu reçois ce texte par e-mail.</p>
      </section>

      <div className="mt-5">
        <Case id="accord">
          J&apos;ai lu et j&apos;accepte l&apos;accord de partenariat
          {!ouverte && ', et que mes achats soient enregistrés pour calculer ma cagnotte'}
        </Case>
      </div>
      {aRetrouver && (
        <p role="alert" className="mt-3 max-w-[60ch] rounded-bouton border border-contour bg-white p-4">
          Tu as déjà une cagnotte en boutique avec ce numéro.{' '}
          <Link href="/account?tab=cagnotte" className="font-semibold underline underline-offset-[3px]">
            Retrouve-la avec ton dernier ticket
          </Link>
          , puis reviens ici accepter l&apos;accord.
        </p>
      )}
      {erreur && (
        <p role="alert" className="mt-3 font-medium text-terracotta">
          {erreur}
        </p>
      )}
      <button type="submit" disabled={envoi} className="bouton mt-4 max-[480px]:w-full">
        {envoi ? 'Un instant…' : 'Accepter et activer mon code'}
      </button>
    </form>
  )
}
