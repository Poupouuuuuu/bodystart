'use client'

import type { LoyaltyMeState } from '@/hooks/useLoyaltyMe'
import ActiverCagnotte from './ActiverCagnotte'
import { numeroMasque } from '@/lib/compte'
import { REDEEM_MIN_BALANCE_CENTS as SEUIL_CENTS } from '@/lib/loyalty/calculate'
import { formatPrice } from '@/lib/utils'

const eur = (cents: number) => formatPrice({ amount: (cents / 100).toFixed(2), currencyCode: 'EUR' })

/**
 * La carte noire : le solde à gauche (ou l'activation), les règles à droite.
 * La colonne de droite accueillera les niveaux quand la nouvelle cagnotte
 * ouvrira : rien ne les annonce avant (décision de Gestion, 22/12/2026).
 */
export default function CarteCagnotte({
  etat,
  onRecharger,
  telephone,
}: {
  etat: LoyaltyMeState
  onRecharger: () => void
  telephone: string | null
}) {
  const active = etat.kind === 'enrolled'
  const solde = active ? etat.customer.loyaltyBalanceCents : 0
  const numero = active ? numeroMasque(telephone) : null
  const reste = SEUIL_CENTS - solde
  return (
    <section
      id="cagnotte"
      aria-labelledby="titre-cagnotte"
      className="bloc grid scroll-mt-24 bg-ink text-white min-[901px]:grid-cols-[minmax(0,7fr)_minmax(0,6fr)] [&_:focus-visible]:outline-white"
    >
      <div className="flex min-h-[290px] flex-col justify-between gap-7 border-white/15 p-[clamp(22px,3vw,44px)] max-[900px]:border-b min-[901px]:min-h-[360px] min-[901px]:border-r">
        <div className="flex items-start justify-between gap-4">
          <span aria-hidden="true" className="mot-marque text-[20px]">
            BODYSTART
          </span>
          {numero && <span className="whitespace-nowrap font-[650] tabular-nums">{numero}</span>}
        </div>
        {etat.kind === 'not_enrolled' ? (
          <ActiverCagnotte onActivee={onRecharger} />
        ) : (
          <>
            <div>
              <h2 id="titre-cagnotte" className="mb-4 font-sans text-[18px] font-normal tracking-normal [font-stretch:100%]">
                Ta cagnotte
              </h2>
              {etat.kind === 'loading' ? (
                <div className="h-[clamp(62px,8.4vw,118px)] w-[60%] animate-pulse rounded-carte bg-white/15" role="status" aria-label="Chargement" />
              ) : active ? (
                <p className="whitespace-nowrap text-[clamp(64px,10.5vw,146px)] font-bold leading-[0.8] tracking-[-0.02em] tabular-nums [font-stretch:78%]">
                  {eur(solde)}
                </p>
              ) : (
                <p className="max-w-[34ch] text-[19px] leading-snug">
                  {etat.kind === 'logged_out'
                    ? 'Reconnecte-toi pour voir ta cagnotte : ta session a expiré.'
                    : 'Ta cagnotte ne répond pas pour le moment. Ton solde est bien gardé.'}
                </p>
              )}
            </div>
            {active ? (
              <p>{solde >= SEUIL_CENTS ? 'Utilisable dès maintenant.' : 'Tu la gagnes en parrainant tes potes.'}</p>
            ) : etat.kind === 'logged_out' ? (
              <a href="/login?redirect=%2Faccount" className="bouton bouton-blanc self-start">
                Me reconnecter
              </a>
            ) : etat.kind === 'error' ? (
              <button type="button" onClick={onRecharger} className="bouton bouton-blanc self-start">
                Réessayer
              </button>
            ) : (
              <p aria-hidden="true">&nbsp;</p>
            )}
          </>
        )}
      </div>
      <div className="flex flex-col justify-center gap-[22px] p-[clamp(22px,3vw,44px)]">
        <p className="text-balance text-[clamp(21px,2vw,27px)] font-[650] leading-[1.25]">
          {active && reste > 0 ? <>Encore {eur(reste)} et tu peux l&apos;utiliser.</> : 'Elle s’utilise en un clic, dans ton panier.'}
        </p>
        {active && (
          <div
            role="img"
            aria-label={`${eur(Math.min(solde, SEUIL_CENTS))} sur ${eur(SEUIL_CENTS)}`}
            className="h-2.5 overflow-hidden rounded-rond bg-white/20"
          >
            <div className="h-full rounded-rond bg-white" style={{ width: `${Math.min(100, (solde / SEUIL_CENTS) * 100)}%` }} />
          </div>
        )}
        <dl className="grid grid-cols-2 gap-2">
          {[
            ['Dès 20\u00a0€', "pour commencer à l'utiliser"],
            ['50\u00a0%', 'du panier au maximum'],
          ].map(([chiffre, texte]) => (
            <div key={chiffre} className="flex flex-col-reverse justify-end rounded-bouton bg-white/[0.08] px-3 py-[13px]">
              <dt className="text-[14px] leading-[1.35] text-[#c9c7c2]">{texte}</dt>
              <dd className="text-[23px] font-bold leading-[1.2]">{chiffre}</dd>
            </div>
          ))}
        </dl>
        <p className="text-[15px] text-[#c9c7c2]">En boutique, donne ton numéro de téléphone. Ta carte, c&apos;est lui.</p>
      </div>
    </section>
  )
}
