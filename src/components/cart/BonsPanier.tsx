'use client'

import { useState } from 'react'
import { useCart } from '@/hooks/useCart'
import { useCodeLien } from '@/hooks/useCodeLien'
import { codeNonApplicable } from '@/lib/cagnotte-panier'
import { contientCarte, panierCarteSeule, sousTotalHorsCarte } from '@/lib/carte-cadeau'
import { bonDuCode, BONS, type Bon } from '@/lib/fidelite/regles'
import type { Programme } from '@/lib/fidelite/programme'
import { avecBon, codeLienPose, REMISE } from '@/lib/partenaires/lien'
import { toast } from '@/lib/toast'
import { formatPrice } from '@/lib/utils'

const eur = (cents: number) => formatPrice({ amount: (cents / 100).toFixed(2), currencyCode: 'EUR' })
const rond = (cents: number) => `${cents / 100}\u00a0€`
const CADRE = 'mt-4 border-t border-ligne pt-4 text-[14.5px] text-ink-mute'

/** Bons de cagnotte dans le panier : un seul par achat, la moitié du panier au plus. */
export default function BonsPanier({ programme }: { programme: Programme }) {
  const { cart, poserCodes } = useCart()
  const lien = useCodeLien()
  const lienPose = codeLienPose(cart?.discountCodes, lien)
  const [envoi, setEnvoi] = useState<string | null>(null)
  const pose = cart?.discountCodes?.find((c) => bonDuCode(c.code))
  const bonPose = bonDuCode(pose?.code)
  const panier = Math.round(parseFloat(String(sousTotalHorsCarte(cart))) * 100)
  const miens = BONS.filter((b) => programme.bons.includes(b.code))

  async function utiliser(bon: Bon) {
    setEnvoi(bon.code)
    try {
      let avant: string[] = []
      const apres = await poserCodes((actuels) => {
        avant = actuels.filter((c) => !bonDuCode(c))
        return avecBon(actuels, bon.code, lien)
      })
      if (codeNonApplicable(apres?.discountCodes, bon.code)) {
        await poserCodes(() => avant).catch(() => {})
        toast.error("Ce bon ne s'applique pas à ce panier : il ne se cumule pas avec un code en pourcentage. Ta cagnotte n'a pas bougé.", { duration: 8000 })
      } else toast.success(`Bon de ${rond(bon.cents)} appliqué${lienPose ? `, à la place du code ${lien}` : ''}`)
    } catch {
      toast.error("Le bon n'a pas pu s'ajouter. Réessaie dans un instant. Ta cagnotte n'a pas bougé.")
    } finally {
      setEnvoi(null)
    }
  }

  async function retirer() {
    setEnvoi('retrait')
    try {
      // Le code du lien, s'il y en a un, revient alors tout seul (CodeDuLien).
      await poserCodes((actuels) => actuels.filter((c) => !bonDuCode(c)))
    } catch {
      toast.error("Le bon n'a pas pu être retiré. Réessaie dans un instant.")
    } finally {
      setEnvoi(null)
    }
  }

  if (pose && bonPose) {
    return (
      <div className={`${CADRE} flex items-center justify-between gap-3`}>
        <p role="status" className="font-semibold text-ink">
          {pose.applicable ? `Bon de ${rond(bonPose.cents)} appliqué` : `Bon de ${rond(bonPose.cents)} : il s'utilise dès ${rond(bonPose.desCents)} de produits`}
        </p>
        <button onClick={retirer} disabled={!!envoi} className="min-h-[44px] underline underline-offset-[3px] hover:text-ink disabled:opacity-50">
          {envoi ? 'Retrait…' : 'Retirer'}
        </button>
      </div>
    )
  }
  if (panierCarteSeule(cart)) return <p className={CADRE}>Ta cagnotte ne s&apos;utilise pas sur une carte cadeau.</p>
  if (miens.length === 0) {
    return (
      <p className={CADRE}>
        Cagnotte : <b className="font-semibold text-ink">{eur(programme.soldeCents)}</b>. Ton premier bon arrive à 5&nbsp;€.
      </p>
    )
  }
  return (
    <section aria-labelledby="panier-cagnotte" className={CADRE}>
      <h3 id="panier-cagnotte" className="mb-2.5 flex justify-between gap-3 font-sans text-[15px] font-[650] text-ink">
        Ta cagnotte
        <span>{eur(programme.soldeCents)}</span>
      </h3>
      <div className="flex flex-wrap gap-2">
        {miens.map((b) => (
          <button
            key={b.code}
            type="button"
            onClick={() => utiliser(b)}
            disabled={!!envoi || panier < b.desCents}
            aria-describedby="panier-bons"
            className="bouton bouton-clair min-h-[44px] flex-1 whitespace-nowrap px-3 disabled:opacity-45"
          >
            {envoi === b.code ? 'Un instant…' : `Bon de ${rond(b.cents)}`}
          </button>
        ))}
      </div>
      <p id="panier-bons" className="mt-2 text-[13px] leading-snug">
        {lienPose && `Un bon remplace le code ${lien} (${REMISE}) : les deux ne vont pas ensemble. `}
        Un bon par achat : 5&nbsp;€ dès 10&nbsp;€, 10&nbsp;€ dès 20&nbsp;€, 20&nbsp;€ dès 40&nbsp;€ de produits{contientCarte(cart) ? ', hors carte cadeau' : ''}.
      </p>
    </section>
  )
}
