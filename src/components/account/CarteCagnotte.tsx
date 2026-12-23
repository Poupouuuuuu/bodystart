'use client'

import type { LoyaltyMeState } from '@/hooks/useLoyaltyMe'
import ActiverCagnotte from './ActiverCagnotte'
import { numeroMasque } from '@/lib/compte'
import { REDEEM_MIN_BALANCE_CENTS as SEUIL_CENTS } from '@/lib/loyalty/calculate'
import type { Programme } from '@/lib/fidelite/programme'
import { BONS, bonDuCode, NIVEAUX } from '@/lib/fidelite/regles'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { formatPrice } from '@/lib/utils'

const eur = (cents: number) => formatPrice({ amount: (cents / 100).toFixed(2), currencyCode: 'EUR' })

const pourcent = (bp: number) => `${bp / 100}\u00a0%`
const court = (cents: number) => (cents % 100 === 0 ? `${(cents / 100).toLocaleString('fr-FR')}\u00a0€` : eur(cents))

const jourMois = (jour: string) =>
  new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })

/** Colonne de droite de la nouvelle cagnotte : le niveau, le cadeau Diamant, puis les bons. */
function Niveau({ programme }: { programme?: Programme }) {
  const max = NIVEAUX[NIVEAUX.length - 1].seuilCents
  const annee = programme?.anneeCents ?? 0
  const nom = programme?.nom ?? NIVEAUX[0].nom
  const suivant = programme ? programme.prochain : { ...NIVEAUX[1], manqueCents: NIVEAUX[1].seuilCents }
  return (
    <>
      <div>
        <p className="text-balance text-[clamp(21px,2vw,27px)] font-[650] leading-[1.25]">Niveau {nom}</p>
        <p className="mt-1 text-[#dedcd7]">Tu gagnes {pourcent(programme?.tauxBp ?? NIVEAUX[0].tauxBp)} sur chaque achat.</p>
      </div>
      <div>
        <div
          role="img"
          aria-label={`${eur(annee)} d'achats cette année`}
          className="relative h-2.5 overflow-hidden rounded-rond bg-white/20"
        >
          <div className="h-full rounded-rond bg-white" style={{ width: `${Math.min(100, (annee / max) * 100)}%` }} />
          {NIVEAUX.slice(1, -1).map((n) => (
            <span key={n.nom} aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${(n.seuilCents / max) * 100}%` }} />
          ))}
        </div>
        {/* Un quart chacun : 300 et 600 € tombent sous leur repère, 1 200 € au bout. */}
        <ol className="mt-2.5 grid grid-cols-4 text-[13px] leading-[1.35] text-[#c9c7c2]">
          {NIVEAUX.map((n, i) => (
            <li key={n.nom} className={i === NIVEAUX.length - 1 ? 'text-right' : 'pr-1'}>
              Niveau
              <b className={`block text-[16px] ${nom === n.nom ? 'text-white' : ''}`}>{n.nom}</b>
              {i === 0 ? pourcent(n.tauxBp) : `dès ${court(n.seuilCents)}`}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[15px]">
          {!suivant
            ? annee >= max || !programme?.cadeauCetteAnnee
              ? 'C’est le niveau le plus haut.'
              : `Atteins ${court(max)} d'achats cette année pour recevoir ta créatine offerte.`
            : suivant.nom === 'Diamant' && programme?.cadeauCetteAnnee
              ? `Encore ${court(suivant.manqueCents)} d'achats cette année pour le niveau Diamant et ta créatine offerte.`
              : `Encore ${court(suivant.manqueCents)} d'achats cette année pour passer au niveau ${suivant.nom}.`}
        </p>
        <p className="mt-1.5 text-[14px] text-[#c9c7c2]">
          Achats comptés cette année{'\u00a0'}: {eur(annee)}. Ton niveau est recalculé le 1er{'\u00a0'}janvier sur l&apos;année écoulée.
        </p>
      </div>
      {programme?.cadeaux.map((c) => (
        <div key={c.code} className="rounded-bouton bg-white px-4 py-4 text-ink">
          <p className="font-[650]">Ta créatine 500{'\u00a0'}g offerte</p>
          <p className="mt-1 text-[15px]">
            Ton code cadeau{'\u00a0'}: <b className="select-all whitespace-nowrap">{c.code}</b>. À utiliser une seule fois, en boutique ou sur le site, avant
            le {jourMois(c.jusquAu)}. En boutique, donne simplement ton numéro. Si elle est en rupture, elle t&apos;attend jusqu&apos;au réassort.
          </p>
        </div>
      ))}
      <ul aria-label="Bons" className="grid grid-cols-3 gap-2">
        {BONS.map((b) => {
          const mien = programme?.bons.includes(b.code)
          return (
            <li key={b.code} className={`rounded-bouton px-3 py-[13px] ${mien ? 'bg-white text-ink' : 'bg-white/[0.08]'}`}>
              <b className="block text-[21px] leading-[1.2]">{court(b.cents)}</b>
              <span className={`block text-[14px] leading-[1.35] ${mien ? 'text-ink-mute' : 'text-[#c9c7c2]'}`}>
                {mien ? 'bon prêt' : `dès ${court(b.desCents)} d'achat`}
              </span>
            </li>
          )
        })}
      </ul>
      <p className="text-[15px] text-[#c9c7c2]">En boutique, donne ton numéro de téléphone. Ta carte, c&apos;est lui.</p>
    </>
  )
}

/** Sous le solde : ce qu'il permet, ce qui expire, ce qui reste dû. */
function resume(p: Programme): string {
  if (p.detteCents > 0) return `${eur(p.detteCents)} à rattraper avec tes prochains achats.`
  const grand = bonDuCode(p.bons.at(-1))
  const bons = grand ? `Ton bon de ${court(grand.cents)} t'attend dans le panier.` : `Encore ${court(BONS[0].cents - p.soldeCents)} et ton premier bon arrive.`
  const fin = p.expire && new Date(p.expire.le)
  // Rappel à partir du 1er novembre, seulement si c'est pour cette année.
  const bientot = fin && fin.getTime() - Date.now() < 62 * 864e5
  return bientot ? `${bons} ${eur(p.expire!.cents)} à utiliser avant le 31 décembre.` : bons
}

/**
 * La carte noire : le solde à gauche (ou l'activation), les règles à droite.
 * Nouvelle cagnotte fermée : rien n'annonce les niveaux ni ne promet la
 * cagnotte au comptoir (décision de Gestion, 22/12/2026).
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
  const programme = active ? etat.programme : undefined
  const solde = active ? (programme?.soldeCents ?? etat.customer.loyaltyBalanceCents) : 0
  const numero = active ? numeroMasque(etat.customer.phone ?? telephone) : null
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
              <p>{programme ? resume(programme) : solde >= SEUIL_CENTS ? 'Utilisable dès maintenant.' : 'Tu la gagnes en parrainant tes potes.'}</p>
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
        {CAGNOTTE_OUVERTE ? (
          <Niveau programme={programme} />
        ) : (
          <>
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
          </>
        )}
      </div>
    </section>
  )
}
