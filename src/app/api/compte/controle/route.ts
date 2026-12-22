// À RETIRER AVANT LA FUSION. Contrôle de l'essai du 22/12/2026, ouvert à la
// main sur l'aperçu après une connexion par code. Répond par oui ou non, sans
// aucune donnée du client.
import { NextResponse } from 'next/server'
import { estApercu } from '@/lib/apercu'
import { lireCompte } from '@/lib/connexion-code/compte-shopify'
import { avecJeton } from '@/lib/connexion-code/session'
import { shopifyFetch } from '@/lib/shopify/client'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const PANIER = `mutation PanierControle($jeton: String!) {
  cartCreate(input: { buyerIdentity: { customerAccessToken: $jeton } }) {
    cart { id checkoutUrl buyerIdentity { customer { id } } }
    userErrors { code message }
  }
}`
type Panier = { cartCreate: { cart: { id: string; checkoutUrl: string; buyerIdentity: { customer: { id: string } | null } } | null; userErrors: { code: string; message: string }[] } }

const essayer = async (nom: string, f: () => Promise<string>) => {
  try {
    return `${nom} : ${await f()}`
  } catch (err) {
    return `${nom} : NON (${err instanceof Error ? err.message.slice(0, 200) : 'erreur'})`
  }
}

export async function GET() {
  if (!estApercu()) return new NextResponse('Introuvable', { status: 404 })
  const lignes = await avecJeton(async (jeton) => {
    const compte = await lireCompte(jeton)
    const commandes = compte.orders.nodes
    const etats = (l: (string | null | undefined)[]) => [...new Set(l)].filter(Boolean).join(', ') || 'aucun'
    return [
      'Connecté : OUI',
      `Commandes lues : ${commandes.length}`,
      `Adresses lues : ${compte.addresses.nodes.length}`,
      `États des commandes : ${etats(commandes.map((c) => c.fulfillmentStatus))}`,
      `Retraits : ${commandes.filter((c) => c.retrait).length}, livrées : ${commandes.filter((c) => c.livree).length}`,
      await essayer('Panier accepté avec ce compte', async () => {
        const { cartCreate: r } = await shopifyFetch<Panier>(PANIER, { jeton })
        if (r.userErrors.length) return `NON (${r.userErrors.map((e) => `${e.code} ${e.message}`).join(' | ')})`
        return r.cart?.buyerIdentity.customer?.id.split('?')[0] === compte.id ? 'OUI, même client' : 'NON, client non reconnu'
      }),
    ]
  }).catch((err) => [`Lecture du compte : NON (${err instanceof Error ? err.message : 'erreur'})`])
  return new NextResponse((lignes ?? ['Connecté : NON. Connecte-toi d’abord sur /login.']).join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'private, no-store' },
  })
}
