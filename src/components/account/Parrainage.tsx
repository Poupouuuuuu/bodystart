'use client'

import Link from 'next/link'
import type { LoyaltyMeState } from '@/hooks/useLoyaltyMe'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { getSiteDomain, getSiteUrl } from '@/lib/site-url'
import { toast } from '@/lib/toast'
import { formatPrice } from '@/lib/utils'

/**
 * Parrainage en vigueur, sans le taux du parrain : il change à l'ouverture de
 * la nouvelle cagnotte (décision de Gestion, 22/12/2026). Les règles complètes
 * restent sur /parrainage.
 */
export default function Parrainage({ etat }: { etat: LoyaltyMeState }) {
  const active = etat.kind === 'enrolled'
  const code = active ? etat.customer.referralCode : null
  const url = getSiteUrl()
  const lien = code && url ? `${url}/?parrain=${code}` : null
  const offre = CAGNOTTE_OUVERTE ? "5 € dans ta cagnotte à ton premier achat dès 60 € si tu l'actives" : "10 € de remise sur ta première commande dès 60 € d'achat"
  const message = `Salut ! Je commande mes compléments sur ${getSiteDomain() || 'BodyStart'}. T'as ${offre} avec mon code ${code}.${lien ? ` Lien direct : ${lien}` : ''}`
  const { filleulsCount: filleuls, earnedNetCents: gagne } = active ? etat.referral : { filleulsCount: 0, earnedNetCents: 0 }

  async function copier() {
    try {
      // Le lien complet applique le code tout seul ; le code nu, non.
      await navigator.clipboard.writeText(lien ?? code!)
      toast.success('Lien de parrainage copié')
    } catch {
      toast.error('Copie impossible')
    }
  }

  return (
    <section
      id="parrainage"
      aria-labelledby="titre-parrainage"
      className="bloc bloc-dedans grid scroll-mt-24 items-center gap-x-10 gap-y-5 bg-sage py-[clamp(24px,3vw,44px)] min-[901px]:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div>
        <h2 id="titre-parrainage" className="text-[clamp(25px,2.7vw,36px)]">
          {CAGNOTTE_OUVERTE ? '5\u00a0€ pour ton pote, 5\u00a0€ pour toi' : '10\u00a0€ pour ton pote, de la cagnotte pour toi'}
        </h2>
        <p className="mt-2.5 max-w-[56ch]">
          {CAGNOTTE_OUVERTE
            ? 'Il active sa cagnotte avec ton code. À son premier achat dès 60\u00a0€, en boutique ou sur le site, vous recevez chacun 5\u00a0€.'
            : 'Il a 10\u00a0€ de remise sur sa première commande, dès 60\u00a0€ d\'achat. Toi, ses achats remplissent ta cagnotte.'}{' '}
          <Link href="/parrainage" className="whitespace-nowrap underline underline-offset-[3px]">
            Comment ça marche
          </Link>
        </p>
        {code && (
          <p className="mt-2.5 text-[15px] text-ink-mute">
            Ton code : <b className="select-all font-[650] text-ink">{code}</b>
            {filleuls > 0 &&
              `. ${filleuls} filleul${filleuls > 1 ? 's' : ''}, ${formatPrice({ amount: (gagne / 100).toFixed(2), currencyCode: 'EUR' })} gagnés.`}
          </p>
        )}
      </div>
      {code ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={copier} className="bouton max-[480px]:w-full">
            Copier mon lien
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="bouton bouton-clair max-[480px]:w-full"
          >
            WhatsApp
          </a>
        </div>
      ) : (
        etat.kind === 'not_enrolled' && (
          <a href="#cagnotte" className="bouton max-[480px]:w-full">
            Active ta cagnotte d&apos;abord
          </a>
        )
      )}
    </section>
  )
}
