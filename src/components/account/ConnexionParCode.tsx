'use client'

import { useEffect, useState } from 'react'
import CadreConnexion, { CHAMP_COMPTE, LIBELLE_COMPTE } from './CadreConnexion'

const ERREURS: Record<string, string> = {
  email: 'Entre une adresse e-mail valable.',
  connexion: "La connexion n'est pas allée au bout. Demande un nouveau code.",
}

/**
 * Connexion et inscription en un écran : l'e-mail ici, le code sur la page de
 * Shopify, puis retour sur le site. Simple formulaire, marche sans JavaScript.
 */
export default function ConnexionParCode({ inscription = false }: { inscription?: boolean }) {
  const [retour, setRetour] = useState('/account')
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    setRetour(p.get('redirect') ?? '/account')
    setErreur(ERREURS[p.get('erreur') ?? ''] ?? null)
    // Retour arrière depuis la page de Shopify : le bouton resservira.
    const revenir = () => setEnvoi(false)
    window.addEventListener('pageshow', revenir)
    return () => window.removeEventListener('pageshow', revenir)
  }, [])

  return (
    <CadreConnexion titre={inscription ? 'Crée ton compte' : 'Connexion'}>
      <form action="/api/compte/connexion" method="post" onSubmit={() => setEnvoi(true)} className="space-y-4">
        {erreur && (
          <p role="alert" className="rounded-bouton bg-terracotta/10 px-4 py-3 text-[15px] font-medium text-terracotta">
            {erreur}
          </p>
        )}
        <input type="hidden" name="retour" value={retour} />
        <div>
          <label htmlFor="email" className={LIBELLE_COMPTE}>
            E-mail
          </label>
          <input id="email" name="email" type="email" required maxLength={254} autoComplete="email" className={CHAMP_COMPTE} placeholder="toi@exemple.fr" />
        </div>
        {inscription && (
          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 py-2">
            <input type="checkbox" name="offres" value="1" className="mt-0.5 h-[22px] w-[22px] flex-none accent-ink" />
            <span className="text-[15px]">Je veux recevoir les offres et les nouvelles de BodyStart par e-mail.</span>
          </label>
        )}
        <button type="submit" disabled={envoi} className="bouton w-full">
          {envoi ? 'Un instant…' : 'Recevoir mon code'}
        </button>
      </form>
      <p className="mt-5">Pas de mot de passe&nbsp;: tu reçois un code par e-mail et tu le tapes sur la page sécurisée de Shopify. Tu reviens ici juste après.</p>
      <dl className="mt-6 border-t border-ligne">
        {[
          ['Première fois', 'Ton compte se crée tout seul'],
          ['Déjà client en boutique', "Prends le même e-mail qu'au comptoir"],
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
