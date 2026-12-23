'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { toast } from '@/lib/toast'
import { useLoyaltyMe } from '@/hooks/useLoyaltyMe'
import { useCustomer } from '@/context/CustomerContext'
import { useCart } from '@/hooks/useCart'
import {
  MESSAGES_CAGNOTTE,
  PLAFOND_CAGNOTTE,
  SEUIL_CAGNOTTE,
  codeNonApplicable,
  formatEurosCentimes,
  messageRefusCagnotte,
} from '@/lib/cagnotte-panier'
import { REDEEM_CART_CAP_RATIO, REDEEM_MIN_BALANCE_CENTS } from '@/lib/loyalty/calculate'
import { contientCarte, panierCarteSeule, sousTotalHorsCarte } from '@/lib/carte-cadeau'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import BonsPanier from './BonsPanier'

// Prefix des codes generes par createRedemptionDiscountCode (cf. src/lib/shopify/loyalty-discounts.ts)
const LOYALTY_CODE_PREFIX = 'LY-'
// Seuil et plafond : configuration du programme (lib/loyalty/calculate), pas
// de valeur en dur ici, pour que les textes suivent un changement de règle.
const MIN_BALANCE_CENTS = REDEEM_MIN_BALANCE_CENTS
const CAP_RATIO = REDEEM_CART_CAP_RATIO

const formatEuros = formatEurosCentimes

const CADRE = 'mt-4 border-t border-ligne pt-4 text-[14.5px] text-ink-mute'
const LIEN = 'font-semibold text-ink underline underline-offset-[3px]'
const RETIRER = 'min-h-[44px] text-ink-mute underline underline-offset-[3px] hover:text-ink disabled:opacity-50'

function eurosToCents(amount: string | number): number {
  const n = typeof amount === 'string' ? parseFloat(amount) : amount
  return Math.round(n * 100)
}

export function CagnotteCartWidget() {
  const { isLoggedIn, isLoading } = useCustomer()
  const { state, refresh } = useLoyaltyMe({
    auth: isLoading ? 'pending' : isLoggedIn ? 'logged_in' : 'logged_out',
  })
  const { cart, applyDiscountCode, removeDiscountCode, closeCart } = useCart()
  const [redeemAmount, setRedeemAmount] = useState(0)
  const [busy, setBusy] = useState(false)

  // Hors carte cadeau : une remise ne s'y applique pas, alors que la cagnotte
  // est débitée du montant réservé. Sinon, avec 100 € de carte et 20 € de
  // produits, le client réserverait 60 € et n'en verrait déduits que 20.
  const subtotalCents = useMemo(() => eurosToCents(sousTotalHorsCarte(cart)), [cart])

  // Detection cagnotte appliquee : si un discountCode du cart commence par LY-
  const appliedLoyaltyCode = useMemo(() => {
    const codes = cart?.discountCodes ?? []
    return codes.find((c) => c.code.startsWith(LOYALTY_CODE_PREFIX))
  }, [cart])

  // Cas A : loading / error -> rien
  if (state.kind === 'loading' || state.kind === 'error') {
    return null
  }

  // Une carte cadeau ne rapporte pas de cagnotte : rien à promettre.
  if (CAGNOTTE_OUVERTE && (state.kind === 'logged_out' || state.kind === 'not_enrolled') && panierCarteSeule(cart)) return null

  // Cas A' : invité — le moment le plus chaud du parcours était le seul
  // endroit où le programme fidélité n'existait pas. Bandeau discret + lien
  // connexion (closeCart : sinon la navigation se fait DERRIÈRE le drawer).
  if (state.kind === 'logged_out') {
    return (
      <p className={CADRE}>
        {/* Sans compte, l'achat n'est pas crédité (CGV 13.1) : on le dit avant de payer (commande #2409). */}
        {CAGNOTTE_OUVERTE ? 'Pour gagner 3\u00a0% sur cet achat,' : 'Parrainage : ton pote a 10 € dès 60 €, toi 5 % de ses achats en cagnotte.'}{' '}
        <Link href={CAGNOTTE_OUVERTE ? '/login?redirect=/account' : '/login?redirect=/account%3Ftab%3Dreferral'} onClick={closeCart} className={`${LIEN} py-3`}>
          {CAGNOTTE_OUVERTE ? 'connecte-toi et active ta cagnotte' : 'Connecte-toi'}
        </Link>
        {CAGNOTTE_OUVERTE && ' avant de payer.'}
      </p>
    )
  }

  // Cas B : not_enrolled -> CTA activer
  if (state.kind === 'not_enrolled') {
    return (
      <p className={CADRE}>
        {CAGNOTTE_OUVERTE ? 'Active ta cagnotte : cet achat te rapporte 3\u00a0%, et 3\u00a0€ si c’est le premier.' : 'Active ton programme fidélité pour gagner sur tes prochaines commandes.'}{' '}
        <Link href="/account?tab=cagnotte" onClick={closeCart} className={`${LIEN} py-3`}>
          Activer
        </Link>
      </p>
    )
  }

  if (state.programme) return <BonsPanier programme={state.programme} />

  const { customer } = state
  const balanceCents = customer.loyaltyBalanceCents

  // Cas E : cagnotte deja appliquee
  if (appliedLoyaltyCode) {
    // Montant réellement déduit par le code LY- (allocations du cart) — sans
    // ça, après un reload impossible de savoir combien la cagnotte a déduit.
    const appliedCents = (cart?.discountAllocations ?? [])
      .filter((a) => a.code?.startsWith(LOYALTY_CODE_PREFIX))
      .reduce((sum, a) => sum + eurosToCents(a.discountedAmount.amount), 0)
    const handleRemove = async () => {
      if (!appliedLoyaltyCode) return
      setBusy(true)
      try {
        await removeDiscountCode(appliedLoyaltyCode.code)
        toast.success('Cagnotte retirée')
      } catch {
        toast.error(MESSAGES_CAGNOTTE.retraitImpossible)
      } finally {
        setBusy(false)
      }
    }
    // Code présent mais refusé par Shopify (non cumulable avec une autre
    // remise) : rien n'est déduit, on le dit au lieu de « Cagnotte appliquée ».
    if (!appliedLoyaltyCode.applicable) {
      return (
        <div className={CADRE}>
          <p role="status" className="text-ink">
            {MESSAGES_CAGNOTTE.nonApplicable}
          </p>
          <button onClick={handleRemove} disabled={busy} className={RETIRER}>
            {busy ? 'Retrait…' : 'Retirer la cagnotte'}
          </button>
        </div>
      )
    }
    return (
      <div className={`${CADRE} flex items-center justify-between gap-3`}>
        <p className="font-semibold text-ink">
          Cagnotte appliquée{appliedCents > 0 ? ` : −${formatEuros(appliedCents)}` : ''}
        </p>
        <button onClick={handleRemove} disabled={busy} className={RETIRER} aria-label="Retirer la cagnotte">
          {busy ? 'Retrait…' : 'Retirer'}
        </button>
      </div>
    )
  }

  // Cas C : enrolled, balance < 20 €
  if (balanceCents < MIN_BALANCE_CENTS) {
    return (
      <p className={CADRE}>
        Cagnotte : <b className="font-semibold text-ink">{formatEuros(balanceCents)}</b>, utilisable dès {SEUIL_CAGNOTTE}.
      </p>
    )
  }

  // Carte cadeau seule au panier : rien sur quoi utiliser la cagnotte.
  if (panierCarteSeule(cart)) {
    return <p className={CADRE}>Ta cagnotte ne s&apos;utilise pas sur une carte cadeau.</p>
  }

  // Cas D : enrolled, balance >= 20 €, slider
  const cap = Math.floor(subtotalCents * CAP_RATIO)
  const maxRedeemCents = Math.min(balanceCents, cap)

  async function handleApply() {
    if (redeemAmount < 1 || redeemAmount > maxRedeemCents) return
    setBusy(true)
    try {
      const res = await fetch('/api/loyalty/me/redeem-online', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          cartSubtotalCents: subtotalCents,
          requestedAmountCents: redeemAmount,
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.redemption?.discountCode) {
        // Jamais json.detail (texte technique : Zod, base de données).
        toast.error(messageRefusCagnotte(res.status, json))
        return
      }
      const code: string = json.redemption.discountCode
      let panier
      try {
        panier = await applyDiscountCode(code)
      } catch {
        // Code réservé mais pas ajouté : il expire seul (1 h), le solde n'est
        // débité qu'à la commande.
        toast.error(MESSAGES_CAGNOTTE.ajoutImpossible)
        return
      }
      if (codeNonApplicable(panier?.discountCodes, code)) {
        await removeDiscountCode(code).catch(() => {})
        toast.error(MESSAGES_CAGNOTTE.nonApplicable, { duration: 8000 })
        return
      }
      toast.success(`Cagnotte appliquée : −${formatEuros(redeemAmount)}`)
      refresh()
      setRedeemAmount(0)
    } catch {
      toast.error(MESSAGES_CAGNOTTE.reseau)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="panier-cagnotte" className={CADRE}>
      <h3 id="panier-cagnotte" className="flex justify-between gap-3 font-sans text-[15px] font-[650] text-ink">
        Ta cagnotte
        <span>{formatEuros(balanceCents)}</span>
      </h3>

      <input
        type="range"
        min={0}
        max={maxRedeemCents}
        step={100}
        value={redeemAmount}
        onChange={(e) => setRedeemAmount(Number(e.target.value))}
        // A11y : sans label le lecteur d'écran annonçait un slider anonyme, et
        // sans valuetext il lisait la valeur en CENTIMES (« 2000 » pour 20 €).
        aria-label="Montant de cagnotte à utiliser"
        aria-valuetext={`${(redeemAmount / 100).toLocaleString('fr-FR')} euros`}
        className="h-11 w-full accent-ink"
      />

      <button onClick={handleApply} disabled={busy || redeemAmount === 0} className="bouton w-full">
        {busy ? 'Un instant…' : redeemAmount > 0 ? `Utiliser ${formatEuros(redeemAmount)}` : 'Choisis le montant à utiliser'}
      </button>

      <p className="mt-2 text-[13px] leading-snug">
        Jusqu&apos;à {PLAFOND_CAGNOTTE} du panier{contientCarte(cart) ? ', hors carte cadeau' : ''}, hors frais de port.
      </p>
    </section>
  )
}
