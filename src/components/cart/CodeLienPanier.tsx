'use client'

import { useState } from 'react'
import { useCart } from '@/hooks/useCart'
import { useCodeLien } from '@/hooks/useCodeLien'
import { codeLienPose, memeCode, oublierCodeLien, REMISE } from '@/lib/partenaires/lien'
import { toast } from '@/lib/toast'

/** Code posé par le lien d'un partenaire : le client le voit et peut le retirer. */
export default function CodeLienPanier() {
  const { cart, poserCodes } = useCart()
  const code = useCodeLien()
  const [envoi, setEnvoi] = useState(false)
  if (!code || !codeLienPose(cart?.discountCodes, code)) return null

  async function retirer() {
    setEnvoi(true)
    try {
      await poserCodes((actuels) => actuels.filter((c) => !memeCode(c, code!)))
      oublierCodeLien()
    } catch {
      toast.error("Le code n'a pas pu être retiré. Réessaie dans un instant.")
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <p className="flex items-center justify-between gap-3">
      <span>
        Code <b className="font-semibold text-ink">{code}</b>{'\u00a0'}: {REMISE}
      </span>
      <button type="button" onClick={retirer} disabled={envoi} className="min-h-[44px] underline underline-offset-[3px] hover:text-ink disabled:opacity-50">
        {envoi ? 'Retrait…' : 'Retirer'}
      </button>
    </p>
  )
}
