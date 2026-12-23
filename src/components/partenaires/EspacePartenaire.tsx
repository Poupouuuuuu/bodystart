'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import type { EspacePartenaire as Donnees } from '@/hooks/usePartenaire'
import { lienCourt } from '@/lib/partenaires/lien'
import { toast } from '@/lib/toast'
import { formatPrice } from '@/lib/utils'
import AccordPartenaire from './AccordPartenaire'

const KitPartenaire = dynamic(() => import('./KitPartenaire'))

const eur = (cents: number) => formatPrice({ amount: (cents / 100).toFixed(2), currencyCode: 'EUR' })
const taux = (bp: number) => `${bp / 100}\u00a0%`
const jour = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })
const copier = (texte: string, fait: string) =>
  navigator.clipboard.writeText(texte).then(
    () => toast.success(fait),
    () => toast.error('Copie impossible')
  )
const LIEN = 'inline-flex min-h-[44px] items-center underline underline-offset-[3px]'

/** Espace du partenaire : l'accord à accepter, puis son code, son taux et ses ventes. */
export default function EspacePartenaire({ espace, panne, recharger }: { espace: Donnees | null; panne: boolean; recharger: () => Promise<void> }) {
  if (panne) return <p role="alert">Ton espace partenaire ne répond pas. Recharge la page dans un instant.</p>
  if (!espace) return <p className="text-ink-mute">Chargement…</p>
  if (espace.etat === 'aucun') {
    return (
      <p>
        Pas de code partenaire sur ce compte.{' '}
        <Link href="/partenaires" className={LIEN}>
          Voir le programme
        </Link>
      </p>
    )
  }
  if (espace.etat === 'accord') return <AccordPartenaire code={espace.code} email={espace.email} telephone={espace.telephone} cagnotte={espace.cagnotte} onAccepte={recharger} />

  const { code, suivant, ventes } = espace
  return (
    <div>
      <h1 className="mb-6 text-[clamp(34px,4.4vw,58px)]">Ton espace partenaire</h1>
      {espace.etat === 'pause' && (
        <p role="status" className="mb-4 rounded-carte border border-contour bg-white p-5">
          Ton code est en pause : il ne marche plus en caisse ni sur le site. Pour le relancer, passe en boutique ou réponds à notre e-mail.
        </p>
      )}
      <div className="grid gap-4 min-[701px]:grid-cols-2">
        <section aria-label="Ton code" className="rounded-bloc bg-ink p-[clamp(22px,3vw,40px)] text-white">
          <p className="text-[#dedcd7]">Ton code</p>
          <p className="select-all break-all text-[clamp(38px,5vw,64px)] font-bold leading-[1.05] tracking-[-0.02em] [font-stretch:78%]">{code}</p>
          <p className="mt-2 text-[#dedcd7]">−5&nbsp;% à chaque achat, en boutique et sur le site.</p>
          <button type="button" onClick={() => copier(code, 'Code copié')} className="bouton bouton-clair mt-5">
            Copier le code
          </button>
          {espace.etat === 'actif' && (
            <div className="mt-6 border-t border-white/20 pt-5">
              <p className="text-[#dedcd7]">Ton lien à partager</p>
              <p className="select-all text-[19px] font-[650]">
                {/* Coupé avant le code, jamais au tiret du nom. */}
                {lienCourt(code).split(/(?=\/avec)/).map((m) => (
                  <span key={m} className="inline-block">
                    {m}
                  </span>
                ))}
              </p>
              <p className="mt-1 text-[#dedcd7]">
                Il ouvre le site et pose ton code tout seul dans le panier. Pour montrer un produit précis, ajoute <b className="font-[650] text-white">?avec={code}</b> à la fin de son adresse.
              </p>
              <button type="button" onClick={() => copier(`https://${lienCourt(code)}`, 'Lien copié')} className="bouton bouton-clair mt-4">
                Copier le lien
              </button>
            </div>
          )}
        </section>
        <section aria-label="Ta commission" className="rounded-bloc bg-sage p-[clamp(22px,3vw,40px)]">
          <p>Ta commission</p>
          <p className="text-[clamp(38px,5vw,64px)] font-bold leading-[1.05] tracking-[-0.02em] [font-stretch:78%]">{taux(espace.tauxBp)}</p>
          <p className="mt-2">
            {eur(espace.total3MoisCents)} d&apos;achats avec ton code sur 3 mois.
            {suivant && ` Encore ${eur(suivant.manqueCents)} pour passer à ${taux(suivant.tauxBp)}.`}
          </p>
          <p className="mt-4 border-t border-ink/20 pt-4">
            <b className="font-[650]">{eur(espace.soldeCents)}</b> de commission dans ta cagnotte.{' '}
            <Link href="/account?tab=cagnotte" className={LIEN}>
              Voir mes bons
            </Link>
          </p>
        </section>
      </div>

      <section aria-labelledby="titre-ventes" className="mt-[clamp(36px,4vw,60px)]">
        <h2 id="titre-ventes" className="mb-4 text-[clamp(25px,2.7vw,36px)]">
          Tes ventes
        </h2>
        {ventes.length === 0 ? (
          <p className="text-ink-mute">Aucune vente pour l&apos;instant. Elle s&apos;affiche ici dès le premier achat avec ton code.</p>
        ) : (
          <table className="w-full text-left tabular-nums">
            <thead className="border-b border-ink text-[15px]">
              <tr>
                <th scope="col" className="py-2 pr-3 font-[650]">Date</th>
                <th scope="col" className="py-2 pr-3 text-right font-[650]">Montant</th>
                <th scope="col" className="py-2 text-right font-[650]">Commission</th>
              </tr>
            </thead>
            <tbody>
              {ventes.map((v) => (
                <tr key={v.le + v.montantCents} className="border-b border-ligne align-top">
                  <td className="py-3 pr-3">
                    {jour(v.le)}
                    <span className="block text-[14.5px] text-ink-mute">
                      {v.enBoutique ? 'En boutique' : 'Sur le site'}
                      {v.rembourse && (v.montantCents === 0 ? ', remboursé' : ', remboursé en partie')}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3 text-right">{eur(v.montantCents)}</td>
                  <td className="whitespace-nowrap py-3 text-right">
                    {eur(v.commissionCents)}
                    <span className="block text-[14.5px] text-ink-mute">{taux(v.tauxBp)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {espace.etat === 'actif' && <KitPartenaire code={code} />}
    </div>
  )
}
