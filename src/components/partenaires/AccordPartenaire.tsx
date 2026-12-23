'use client'

import Link from 'next/link'
import { useState } from 'react'
import { accord, VERSION_ACCORD } from '@/lib/partenaires/accord'
import { fixe } from '@/components/marketing/PageProgramme'
import { Case, Champ } from './champs'

const ERREURS: Record<string, string> = {
  champs: 'Il manque une information, ou le SIRET n’a pas 14 chiffres. Relis le formulaire.',
  code_pris: 'Ton code vient d’être pris par quelqu’un d’autre. Appelle-nous au 07 61 84 75 80, on t’en choisit un autre.',
  introuvable: 'Ton code est déjà actif, ou ta fiche a changé. Recharge la page.',
  cagnotte: 'Active d’abord ta cagnotte : ta commission y est versée.',
}

/** L'accord en entier, complété au fil de la saisie, puis la case. Le code s'active juste après. */
export default function AccordPartenaire({ code, email, cagnotte, onAccepte }: { code: string; email: string; cagnotte: boolean; onAccepte: () => Promise<void> }) {
  const [c, setC] = useState({ nom: '', adresse: '', pays: 'France', siret: '' })
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const champ = (nom: keyof typeof c) => ({ value: c[nom], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setC({ ...c, [nom]: e.target.value }) })
  const vide = (v: string, t: string) => v.trim() || `[${t}]`

  if (!cagnotte) {
    return (
      <div>
        <h1 className="mb-4 text-[clamp(34px,4.4vw,58px)]">Ton code est prêt : {code}</h1>
        <p className="max-w-[56ch] text-[18px]">Avant de l&apos;activer, il te faut une cagnotte : c&apos;est là que ta commission arrive. Ça prend une minute, avec ton numéro.</p>
        <Link href="/account?tab=cagnotte" className="bouton mt-6">
          Activer ma cagnotte
        </Link>
      </div>
    )
  }

  async function accepter(e: React.FormEvent) {
    e.preventDefault()
    setEnvoi(true)
    setErreur(null)
    const res = await fetch('/api/partenaires/moi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...c, accepte: true, version: VERSION_ACCORD }),
    }).catch(() => null)
    if (res?.ok) {
      await onAccepte()
      return window.scrollTo({ top: 0 })
    }
    const corps = (await res?.json().catch(() => null)) as { error?: string } | null
    setErreur(ERREURS[corps?.error ?? ''] ?? "L'accord n'est pas enregistré et ton code n'est pas actif. Réessaie dans un instant.")
    setEnvoi(false)
  }

  return (
    <form onSubmit={accepter}>
      <h1 className="mb-4 text-[clamp(34px,4.4vw,58px)]">Ton code est prêt : {code}</h1>
      <p className="mb-6 max-w-[60ch] text-[18px]">Complète tes informations, lis l&apos;accord et accepte-le. Ton code s&apos;active juste après.</p>
      <div className="grid max-w-[760px] gap-x-5 gap-y-4 min-[701px]:grid-cols-2">
        <Champ id="nom" label="Nom et prénom, ou raison sociale" required minLength={3} maxLength={120} autoComplete="name" {...champ('nom')} />
        <Champ id="adresse" label="Adresse postale complète" required minLength={10} maxLength={240} autoComplete="street-address" {...champ('adresse')} />
        <Champ id="pays" label="Pays où tu paies tes impôts" required minLength={2} maxLength={60} autoComplete="country-name" {...champ('pays')} />
        <Champ id="siret" label="SIRET, si tu en as un" inputMode="numeric" maxLength={20} autoComplete="off" {...champ('siret')} />
      </div>

      <section aria-labelledby="titre-accord" className="mt-8 rounded-carte border border-contour bg-white p-[clamp(18px,3vw,40px)]">
        <h2 id="titre-accord" className="mb-5 text-[clamp(25px,2.7vw,36px)]">
          Accord de partenariat
        </h2>
        {accord({ nom: vide(c.nom, 'nom'), adresse: vide(c.adresse, 'adresse postale'), pays: vide(c.pays, 'pays'), siret: c.siret.trim() || null, email, code }).map((s) => (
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
        <Case id="accord">J&apos;ai lu et j&apos;accepte l&apos;accord de partenariat</Case>
      </div>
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
