'use client'

import type { EtatCadeaux } from '@/lib/paliers/panier'
import { nomPalier } from '@/lib/panier-affichage'

/**
 * Sous les articles : ce que les lignes cadeaux ne disent pas seules. Un cadeau
 * retiré par le client n'est jamais remis de force, il le reprend ici.
 */
export default function CadeauxPanier({ etat, onAjouter }: { etat: EtatCadeaux; onAjouter: (montant: number) => void }) {
  const cadeaux = etat.etats.filter((e) => e.palier.type === 'cadeau' && e.atteint && e.parAchat === 0 && e.lignes.length === 0)
  const refuses = cadeaux.filter((e) => e.refuse && !e.nonAccorde)
  // Shopify a offert les Crunch Bar achetées à la place du shaker (lib/paliers/panier).
  const shakerPerdu = etat.offertsParAchat > 1 && cadeaux.length > 0
  if (refuses.length === 0 && !shakerPerdu) return null
  return (
    <div className="border-b border-ligne py-1 text-[14px]">
      {refuses.map((e) => (
        <p key={e.palier.montant}>
          <button type="button" onClick={() => onAjouter(e.palier.montant)} className="min-h-[44px] font-semibold underline underline-offset-[3px]">
            Ajouter mon cadeau
          </button>
          <span className="text-ink-mute">{`\u00a0: ${nomPalier(e.palier)}`}</span>
        </p>
      ))}
      {shakerPerdu && <p className="py-2 text-ink-mute">Tes Crunch Bar sont offertes à la place du shaker.</p>}
    </div>
  )
}
