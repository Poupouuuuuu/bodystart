import type { Metadata } from 'next'
import AjouterAchat from '@/components/caisse/AjouterAchat'
import { caisseCoupee } from '@/lib/fidelite/caisse'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'

// Page ouverte par le QR code du comptoir : comme /jeu, hors du groupe
// (nutrition), sans menu ni panier, absente du sitemap, jamais indexée.
export const metadata: Metadata = {
  title: 'Ajoute cet achat à ta cagnotte',
  description: 'Tu viens de payer dans ta boutique BodyStart de Coignières ? Ajoute cet achat à ta cagnotte.',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

// L'interrupteur (métachamp caisse_coupee) ferme l'envoi tout de suite, la page en une minute.
export const revalidate = 60

export default async function CaissePage() {
  // Shopify muet : la page reste, l'envoi dira ce qu'il en est.
  const ouverte = CAGNOTTE_OUVERTE && !(await caisseCoupee().catch(() => false))
  return (
    <main className="flex min-h-[100svh] flex-col bg-canvas pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
      <header className="mb-4 mt-1 flex justify-center px-4">
        <span className="mot-marque text-[23px]">BODYSTART</span>
      </header>
      <AjouterAchat ouverte={ouverte} />
    </main>
  )
}
