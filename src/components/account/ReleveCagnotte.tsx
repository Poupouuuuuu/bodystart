'use client'

import { useEffect, useState } from 'react'
import { ORIGINES, relevePourEcran, type Releve } from '@/lib/fidelite/releve'
import { formatPrice } from '@/lib/utils'

const eur = (cents: number) => formatPrice({ amount: (cents / 100).toFixed(2), currencyCode: 'EUR' })

/** Relevé de la cagnotte, réservé à l'équipe : totaux et export pour Finances. */
export default function ReleveCagnotte() {
  const [r, setR] = useState<{ releve: Releve; gardes: string[] } | null>(null)
  const [panne, setPanne] = useState(false)
  useEffect(() => {
    fetch('/api/loyalty/admin/releve', { cache: 'no-store' })
      .then(async (res) => (res.ok ? setR(await res.json()) : setPanne(true)))
      .catch(() => setPanne(true))
  }, [])
  if (panne) return <p role="alert">Le relevé de la cagnotte ne répond pas. Recharge la page.</p>
  if (!r) return <p className="text-ink-mute">Chargement du relevé…</p>
  const { releve: v } = r
  const { gains, bonsUtilises, bonsCents } = relevePourEcran(v)
  return (
    <section aria-labelledby="titre-releve" className="mb-10 rounded-carte border border-contour bg-white p-5 md:p-7">
      <h2 id="titre-releve" className="mb-4 text-[clamp(25px,2.7vw,36px)]">
        Cagnotte : relevé
      </h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 tabular-nums min-[701px]:grid-cols-4">
        {[
          ['Soldes à honorer', eur(v.solde_cents)],
          ['Comptes', `${v.comptes}, dont ${v.comptes_avec_solde} avec un solde`],
          ['Bons utilisés', bonsUtilises ? `${bonsUtilises}, soit ${eur(bonsCents)}` : 'Aucun'],
          ['Expiré', eur(v.expire_cents)],
        ].map(([t, d]) => (
          <div key={t}>
            <dt className="text-[14.5px] text-ink-mute">{t}</dt>
            <dd className="font-[650]">{d}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[420px] text-left text-[15px] tabular-nums">
          <thead>
            <tr className="border-b border-ligne">
              {['Mois du gain', 'Origine', 'Gagné', 'Restant'].map((t) => (
                <th key={t} scope="col" className="py-2 pr-4 font-[650]">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {gains.map((g) => (
              <tr key={g.mois + g.origine} className="border-b border-ligne">
                <td className="py-2 pr-4">{g.mois}</td>
                <td className="py-2 pr-4">{ORIGINES[g.origine] ?? g.origine}</td>
                <td className="py-2 pr-4">{eur(g.gagne_cents)}</td>
                <td className="py-2">{eur(g.restant_cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 flex flex-wrap gap-x-5 text-[15px]">
        {[['Exporter le relevé du jour', ''], ...r.gardes.slice(0, 8).map((j) => [`Relevé du ${j.split('-').reverse().join('/')}`, `&jour=${j}`])].map(([t, q]) => (
          <a key={t} href={`/api/loyalty/admin/releve?format=csv${q}`} className="inline-flex min-h-[44px] items-center underline underline-offset-[3px]">
            {t}
          </a>
        ))}
      </p>
    </section>
  )
}
