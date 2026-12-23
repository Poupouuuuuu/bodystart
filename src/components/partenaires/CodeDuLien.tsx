'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useCart } from '@/hooks/useCart'
import { useCodeLien } from '@/hooks/useCodeLien'
import { estLigneCarte } from '@/lib/carte-cadeau'
import { codeLienPose, garderCodeLien, memeCode, oublierCodeLien, PARAMETRE, REMISE } from '@/lib/partenaires/lien'
import { normaliserCode, refusCode } from '@/lib/partenaires/regles'
import { toast } from '@/lib/toast'

const MESSAGE = 'code-lien'

/**
 * Arrivée par le lien d'un partenaire : le code est vérifié, annoncé, puis posé
 * tout seul dans le panier. Il ne remplace jamais un code déjà là. Code
 * inconnu, arrêté ou en pause : aucun message.
 */
export default function CodeDuLien() {
  const { cart, isLoading, isInitializing, poserCodes } = useCart()
  const code = useCodeLien()
  const [arrive, setArrive] = useState<string | null>(null)
  const essai = useRef('')

  const retirer = useCallback(() => {
    const lien = arrive ?? code
    oublierCodeLien()
    if (lien) poserCodes((actuels) => (actuels.some((c) => memeCode(c, lien)) ? actuels.filter((c) => !memeCode(c, lien)) : null)).catch(() => {})
  }, [arrive, code, poserCodes])
  const retirerRef = useRef(retirer)
  useEffect(() => {
    retirerRef.current = retirer
  }, [retirer])

  useEffect(() => {
    const url = new URL(window.location.href)
    const brut = url.searchParams.get(PARAMETRE)
    if (brut === null) return
    url.searchParams.delete(PARAMETRE)
    window.history.replaceState({}, '', url.pathname + url.search + url.hash)
    const lu = normaliserCode(brut)
    if (refusCode(lu)) return
    fetch(`/api/partenaires/code?code=${lu}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((r: { actif?: boolean } | null) => r?.actif === true && setArrive(lu))
      .catch(() => {})
  }, [])

  // Annoncé une fois le panier connu : avec un autre code déjà posé, rien ne change et rien n'est promis.
  useEffect(() => {
    if (!arrive || isInitializing) return
    setArrive(null)
    if (cart?.discountCodes?.some((c) => !memeCode(c.code, arrive))) return
    garderCodeLien(arrive)
    toast.info(`${REMISE} avec le code ${arrive}. Il se pose tout seul dans ton panier.`, {
      id: MESSAGE,
      duration: 10000,
      action: { libelle: 'Retirer', faire: () => retirerRef.current() },
    })
  }, [arrive, cart?.discountCodes, isInitializing])

  useEffect(() => {
    if (cart?.discountCodes?.length) {
      essai.current = '' // un bon retiré ensuite laisse revenir le code du lien
      return
    }
    if (!code || !cart || isLoading || isInitializing) return
    if (!cart.lines.nodes.some((l) => !estLigneCarte(l))) return
    // Une panne passagère se retente au prochain changement du panier.
    const cle = `${cart.id}|${code}|${cart.totalQuantity}`
    if (essai.current === cle) return
    essai.current = cle
    poserCodes((actuels) => (actuels.length ? null : [code]))
      .then((apres) => {
        if (!apres) return
        // Visible dans le panier : l'annonce a fait son travail.
        toast.fermer(MESSAGE)
        if (codeLienPose(apres.discountCodes, code)) return
        // Arrêté depuis l'arrivée : le code s'efface sans bruit.
        oublierCodeLien()
        return poserCodes((actuels) => actuels.filter((c) => !memeCode(c, code)))
      })
      .catch((err) => console.warn('[partenaires] code du lien non posé :', err))
  }, [cart, code, isInitializing, isLoading, poserCodes])

  return null
}
