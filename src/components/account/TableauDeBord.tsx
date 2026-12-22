'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import CarteCagnotte from './CarteCagnotte'
import MesAchats from './MesAchats'
import Mouvements from './Mouvements'
import Parrainage from './Parrainage'
import SuiviCommande from './SuiviCommande'
import { useLoyaltyMe } from '@/hooks/useLoyaltyMe'
import { suiviCommande } from '@/lib/compte'
import type { Customer } from '@/lib/shopify/customer'

export interface RaccourciCompte {
  label: string
  detail: string
  href: string
}

const RACCOURCI = 'block min-h-[70px] w-full rounded-carte border border-contour bg-white p-[18px] text-left transition-colors hover:border-ink'

/** Accueil de l'espace client : commande en cours, cagnotte, achats, parrainage. */
export default function TableauDeBord({
  customer,
  ancre,
  raccourcis,
  parrainage,
  onDeconnexion,
}: {
  customer: Customer
  /** Section demandée par un ancien lien (?tab=orders, cagnotte, referral). */
  ancre: string | null
  raccourcis: RaccourciCompte[]
  /** Faux pour un partenaire : ses recrues passent par son code partenaire. */
  parrainage: boolean
  onDeconnexion: () => void
}) {
  const { state, refresh } = useLoyaltyMe()
  const commandes = customer.orders?.nodes ?? []
  const maintenant = new Date()
  const suivis = commandes.flatMap((c) => {
    const suivi = suiviCommande(c, maintenant)
    return suivi ? [{ numero: c.orderNumber, suivi }] : []
  })

  // Après le chargement de la cagnotte : la hauteur de la page ne bouge plus.
  const pret = state.kind !== 'loading'
  useEffect(() => {
    if (ancre && pret) document.getElementById(ancre)?.scrollIntoView({ block: 'start' })
  }, [ancre, pret])

  const depuis = new Date(customer.createdAt).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })
  return (
    <div className="mx-auto max-w-[1440px] pb-[clamp(44px,5vw,76px)]">
      <div className="pleine-largeur flex flex-wrap items-end justify-between gap-x-[30px] gap-y-2 pb-[clamp(18px,2vw,26px)] pt-[clamp(26px,3.4vw,48px)]">
        <h1 className="break-words text-[clamp(38px,5vw,68px)]">Salut{customer.firstName ? ` ${customer.firstName}` : ''}</h1>
        <p className="text-[15px] text-ink-mute">Membre depuis {depuis}</p>
      </div>

      {suivis.slice(0, 2).map((s) => (
        <SuiviCommande key={s.numero} {...s} />
      ))}
      <CarteCagnotte etat={state} onRecharger={refresh} telephone={customer.phone} />

      <div className="pleine-largeur grid gap-x-[clamp(24px,4vw,64px)] gap-y-[clamp(36px,4vw,60px)] py-[clamp(38px,4.4vw,68px)] min-[901px]:grid-cols-[minmax(0,7fr)_minmax(0,6fr)]">
        <section id="achats" aria-labelledby="titre-achats" className="scroll-mt-24">
          <h2 id="titre-achats" className="mb-4 text-[clamp(25px,2.7vw,36px)]">
            Mes achats
          </h2>
          <MesAchats commandes={commandes} />
        </section>
        {state.kind === 'enrolled' && (
          <section aria-labelledby="titre-mouvements">
            <h2 id="titre-mouvements" className="mb-4 text-[clamp(25px,2.7vw,36px)]">
              Ma cagnotte, ligne par ligne
            </h2>
            <Mouvements lignes={state.recentTransactions} />
          </section>
        )}
      </div>

      {parrainage && <Parrainage etat={state} />}

      <nav aria-label="Mon compte" className="pleine-largeur mt-[clamp(38px,4.4vw,68px)]">
        <ul className="grid gap-3 min-[761px]:grid-cols-2 min-[1061px]:grid-cols-3">
          {raccourcis.map((r) => (
            <li key={r.href}>
              <Link href={r.href} className={RACCOURCI}>
                <b className="block font-[650]">{r.label}</b>
                <span className="block break-words text-[14.5px] text-ink-mute">{r.detail}</span>
              </Link>
            </li>
          ))}
          <li>
            <button type="button" onClick={onDeconnexion} className={RACCOURCI}>
              <b className="block font-[650]">Me déconnecter</b>
              <span className="block text-[14.5px] text-ink-mute">Sur cet appareil</span>
            </button>
          </li>
        </ul>
      </nav>
    </div>
  )
}
