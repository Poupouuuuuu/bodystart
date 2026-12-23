'use client'

import { useCallback, useEffect, useState } from 'react'
import { GENRES, type Genre, type Statut } from '@/lib/partenaires/regles'
import { toast } from '@/lib/toast'
import { formatPrice } from '@/lib/utils'
import { Champ, CHAMP } from './champs'

const CHEMIN = '/api/loyalty/admin/partenaires'
const eur = (cents: number) => formatPrice({ amount: (cents / 100).toFixed(2), currencyCode: 'EUR' })
const STATUTS: Record<Statut, string> = { demande: 'À valider', valide: 'Accord pas encore accepté', actif: 'Actif', pause: 'En pause', arrete: 'Arrêté' }
const ERREURS: Record<string, string> = {
  code_pris: 'Ce code existe déjà dans Shopify ou chez un partenaire. Choisis-en un autre.',
  code_refuse: 'Code refusé : 3 à 15 lettres ou chiffres, pas de nombre à la fin (10, 20…), pas un code de la boutique.',
  email_connu: 'Un partenaire a déjà cet e-mail.',
  introuvable: 'La fiche a changé entre-temps. La liste vient d’être rechargée.',
}

interface Ligne {
  id: string
  statut: Statut
  prenom: string
  genre: Genre
  compte: string | null
  ville: string | null
  email: string | null
  telephone: string | null
  code: string
  taux_min_bp: number
  correction_cents: number
  total_3_mois_cents: number
  ventes: number
  commission_cents: number
}
type Action = 'valider' | 'refuser' | 'pause' | 'reprendre' | 'arreter'
const ACTIONS: Record<Statut, [Action, string][]> = {
  demande: [['valider', 'Valider et prévenir'], ['refuser', 'Refuser et prévenir']],
  valide: [['valider', "Renvoyer l'e-mail"], ['arreter', 'Arrêter']],
  actif: [['pause', 'Mettre en pause'], ['arreter', 'Arrêter']],
  pause: [['reprendre', 'Relancer le code'], ['arreter', 'Arrêter']],
  arrete: [['valider', 'Reproposer un accord']],
}

/** Partenaires, réservé à l'équipe : demandes à valider, suivi, export annuel. */
export default function PartenairesEquipe() {
  const [lignes, setLignes] = useState<Ligne[] | null>(null)
  /** Codes dont il manque l'adresse complète, au-delà de 200 € de commission dans l'année. */
  const [aDemander, setADemander] = useState<string[]>([])
  const [panne, setPanne] = useState(false)
  const [codes, setCodes] = useState<Record<string, string>>({})
  const [enCours, setEnCours] = useState<string | null>(null)
  /** Action sans retour, cliquée une fois : le 2e clic la fait. */
  const [aConfirmer, setAConfirmer] = useState<string | null>(null)

  const charger = useCallback(async () => {
    const res = await fetch(CHEMIN, { cache: 'no-store' }).catch(() => null)
    if (res?.ok) {
      const r = (await res.json()) as { partenaires: Ligne[]; aDemander?: string[] }
      setLignes(r.partenaires)
      setADemander(r.aDemander ?? [])
    }
    setPanne(!res?.ok)
  }, [])
  useEffect(() => void charger(), [charger])

  async function envoyer(corps: object, cle: string, sansEmail = 'Fiche validée, mais l’e-mail n’est pas parti. Renvoie-le.'): Promise<boolean> {
    setEnCours(cle)
    const res = await fetch(CHEMIN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }).catch(() => null)
    const r = (await res?.json().catch(() => null)) as { error?: string; emailParti?: boolean } | null
    if (!res?.ok) toast.error(ERREURS[r?.error ?? ''] ?? 'Ça n’a pas marché. Réessaie dans un instant.')
    else if (r?.emailParti === false) toast.error(sansEmail)
    else toast.success('C’est fait')
    await charger()
    setEnCours(null)
    setAConfirmer(null)
    return !!res?.ok
  }

  function agir(l: Ligne, action: Action) {
    const cle = `${l.id}:${action}`
    if ((action === 'refuser' || action === 'arreter') && aConfirmer !== cle) return setAConfirmer(cle)
    void envoyer({ action, id: l.id, ...(action === 'valider' && codes[l.id] ? { code: codes[l.id] } : {}) }, cle, action === 'refuser' ? `Demande effacée, mais l’e-mail n’est pas parti. Écris à ${l.email}.` : undefined)
  }

  async function creer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formulaire = e.currentTarget
    const f = Object.fromEntries(new FormData(formulaire)) as Record<string, string>
    const ok = await envoyer(
      {
        action: 'creer',
        prenom: f['p-prenom'],
        genre: f['p-genre'],
        email: f['p-email'],
        code: f['p-code'],
        tauxMin: Number(f['p-taux']),
        duCents: Math.round(Number((f['p-du'] || '0').replace(',', '.')) * 100),
        duMotif: f['p-motif'],
      },
      'creer'
    )
    if (ok) formulaire.reset()
  }

  const annee = new Date().getFullYear()
  return (
    <section aria-labelledby="titre-partenaires" className="mb-10 rounded-carte border border-contour bg-white p-5 md:p-7">
      <h2 id="titre-partenaires" className="mb-4 text-[clamp(25px,2.7vw,36px)]">
        Partenaires
      </h2>
      {panne && <p role="alert">La liste ne répond pas. Recharge la page.</p>}
      {!panne && !lignes && <p className="text-ink-mute">Chargement…</p>}
      {lignes?.length === 0 && <p className="text-ink-mute">Aucun partenaire pour l&apos;instant.</p>}
      <ul className="divide-y divide-ligne">
        {lignes?.map((l) => (
          <li key={l.id} className="py-4">
            <p className="font-[650]">
              {l.code} : {l.prenom}, {GENRES[l.genre].toLowerCase()}
              {l.ville && `, ${l.ville}`}
            </p>
            <p className="break-words text-[15px] text-ink-mute">
              {STATUTS[l.statut]}. {[l.email, l.telephone, l.compte].filter(Boolean).join(', ')}
            </p>
            {(l.ventes > 0 || l.correction_cents > 0 || l.taux_min_bp > 500) && (
              <p className="text-[15px] tabular-nums">
                {l.ventes > 0 && `${l.ventes} ventes, ${eur(l.total_3_mois_cents)} sur 3 mois, ${eur(l.commission_cents)} de commission. `}
                {l.taux_min_bp > 500 && `Taux minimum ${l.taux_min_bp / 100}\u00a0%. `}
                {l.correction_cents > 0 && `${eur(l.correction_cents)} à verser à l'accord.`}
              </p>
            )}
            {aDemander.includes(l.code) && <p className="mt-1 text-[15px] font-[650]">Plus de 200&nbsp;€ de commission cette année : demander ses coordonnées complètes.</p>}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {l.statut === 'demande' && (
                <input
                  aria-label={`Code de ${l.prenom}`}
                  value={codes[l.id] ?? l.code}
                  onChange={(e) => setCodes({ ...codes, [l.id]: e.target.value.toUpperCase() })}
                  className={`${CHAMP} max-w-[200px]`}
                />
              )}
              {ACTIONS[l.statut].map(([a, t]) => (
                <button key={a} type="button" disabled={enCours !== null} onClick={() => agir(l, a)} className={a === 'valider' || a === 'reprendre' ? 'bouton' : 'bouton bouton-clair'}>
                  {aConfirmer === `${l.id}:${a}` ? 'Confirmer' : t}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>

      <details className="mt-5 border-t border-ligne pt-3">
        <summary className="min-h-[44px] cursor-pointer py-2 font-[650]">Créer une fiche à la main</summary>
        <form onSubmit={creer} className="mt-3 grid gap-x-5 gap-y-4 min-[701px]:grid-cols-2">
          <Champ id="p-prenom" label="Prénom" required maxLength={60} autoComplete="off" />
          <div>
            <label htmlFor="p-genre" className="mb-2 block text-[15px] font-semibold">
              Type
            </label>
            <select id="p-genre" name="p-genre" className={CHAMP}>
              {Object.entries(GENRES).map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <Champ id="p-email" label="E-mail de son espace client" type="email" required maxLength={160} autoComplete="off" />
          <Champ id="p-code" label="Code" required maxLength={24} autoComplete="off" />
          <div>
            <label htmlFor="p-taux" className="mb-2 block text-[15px] font-semibold">
              Commission minimum
            </label>
            <select id="p-taux" name="p-taux" className={CHAMP}>
              <option value="5">5 %, comme tout le monde</option>
              <option value="7">7 %</option>
              <option value="10">10 %</option>
            </select>
          </div>
          <Champ id="p-du" label="Commission déjà due (€)" inputMode="decimal" pattern="\d{1,3}([.,]\d{1,2})?" autoComplete="off" aide="Versée dans sa cagnotte quand l'accord est accepté." />
          <Champ id="p-motif" label="Pourquoi (commandes…)" maxLength={120} autoComplete="off" />
          <button type="submit" disabled={enCours !== null} className="bouton self-end">
            Créer la fiche
          </button>
        </form>
      </details>
      <p className="mt-3 flex flex-wrap gap-x-5 text-[15px]">
        {[annee, annee - 1].map((a) => (
          <a key={a} href={`${CHEMIN}?annee=${a}`} className="inline-flex min-h-[44px] items-center underline underline-offset-[3px]">
            Exporter les commissions {a}
          </a>
        ))}
      </p>
    </section>
  )
}
