import { NextResponse } from 'next/server'

/**
 * Un aperçu Vercel peut lire la cagnotte, jamais l'écrire : on y essaie la
 * connexion avec de vrais comptes (22/12/2026).
 */
export const estApercu = () => process.env.VERCEL_ENV === 'preview'
export const refusApercu = () => NextResponse.json({ error: 'apercu' }, { status: 503 })
