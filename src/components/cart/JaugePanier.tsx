'use client'

import type { ReactNode } from 'react'
import { formatPrice } from '@/lib/utils'
import { prochainPalier } from '@/lib/paliers'
import type { EtatCadeaux } from '@/lib/paliers/panier'
import { accrochePalier, nomPalier } from '@/lib/panier-affichage'

const euros = (n: number) => formatPrice({ amount: n.toFixed(2), currencyCode: 'EUR' })

interface Repere {
  cle: string
  nom: string
  montant: number
  atteint: boolean
}

/** Phrase, piste verte et une colonne par palier, à sa place sur la piste. */
function Jauge({ phrase, valeur, reperes, children }: { phrase: ReactNode; valeur: number; reperes: Repere[]; children?: ReactNode }) {
  const max = reperes[reperes.length - 1].montant
  return (
    <div className="flex-shrink-0 border-b border-ligne pb-4 text-[14.5px] leading-snug">
      <p aria-live="polite">{phrase}</p>
      <div
        className="mt-2 h-[5px] overflow-hidden rounded-rond bg-sage"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.min(max, Math.round(valeur))}
        aria-label="Progression vers les cadeaux et la livraison offerte"
      >
        <div className="h-full rounded-rond bg-achat transition-[width] duration-[400ms]" style={{ width: `${Math.min(100, (valeur / max) * 100)}%` }} />
      </div>
      <ul
        className="mt-2 grid text-right text-[13px] leading-tight text-ink-mute"
        style={{ gridTemplateColumns: reperes.map((r, i) => `minmax(min-content, ${r.montant - (reperes[i - 1]?.montant ?? 0)}fr)`).join(' ') }}
      >
        {reperes.map((r) => (
          <li key={r.cle} className="pl-1">
            <span className="block whitespace-nowrap font-semibold text-ink">
              {r.atteint && (
                <>
                  <span aria-hidden="true" className="text-achat">✓ </span>
                  <span className="sr-only">Atteint : </span>
                </>
              )}
              {r.nom}
            </span>
            {euros(r.montant).replace(',00', '')}
          </li>
        ))}
      </ul>
      {children}
    </div>
  )
}

/** Sans paliers (route /api/paliers indisponible) : la livraison offerte seule. */
export function JaugeLivraison({ valeur, seuil }: { valeur: number; seuil: number }) {
  const atteint = valeur >= seuil
  return (
    <Jauge
      phrase={atteint ? 'Ta livraison est offerte.' : <Reste montant={seuil - valeur} suite="la livraison offerte" />}
      valeur={valeur}
      reperes={[{ cle: 'livraison', nom: 'Livraison', montant: seuil, atteint }]}
    />
  )
}

function Reste({ montant, suite }: { montant: number; suite: string }) {
  return (
    <>
      Plus que <b className="font-[650]">{euros(montant)}</b> pour {suite}.
    </>
  )
}

/**
 * Jauge des paliers du tiroir panier. Montants, libellés et périodes viennent
 * du métachamp (via useCadeaux) ; ce composant ne fait qu'afficher.
 */
export default function JaugePanier({ etat, onAjouter }: { etat: EtatCadeaux; onAjouter: (montant: number) => void }) {
  const { horsBase, baseCadeaux, offertsParAchat } = etat
  // Cadeau que Shopify n'accorde pas avec ce panier (remises non cumulables) : retiré du panier, et plus affiché ici.
  const etats = etat.etats.filter((e) => !(e.palier.type === 'cadeau' && e.nonAccorde && e.lignes.length === 0))
  if (etats.length === 0) return null
  const aCadeaux = etats.some((e) => e.palier.type === 'cadeau')
  const prochain = prochainPalier(etats)
  const accroche = prochain && accrochePalier(prochain.palier)
  // Palier cadeau atteint sans son cadeau au panier : Shopify a offert les articles achetés à sa place.
  const cadeauSuperieurPerdu = etats.some((e) => e.palier.type === 'cadeau' && e.atteint && e.parAchat === 0 && e.lignes.length === 0)
  // Cadeau retiré par le client : jamais remis de force, il le reprend ici.
  const refuses = etats.filter((e) => e.palier.type === 'cadeau' && e.atteint && e.refuse && !e.nonAccorde && e.lignes.length === 0 && e.parAchat === 0)

  return (
    <Jauge
      phrase={
        !prochain ? (
          'Tous les paliers sont atteints.'
        ) : accroche ? (
          <Reste montant={prochain.reste} suite={accroche} />
        ) : (
          <>
            Plus que <b className="font-[650]">{euros(prochain.reste)}</b>{'\u00a0'}: {prochain.palier.libelle}
          </>
        )
      }
      valeur={aCadeaux ? baseCadeaux : etats[0].base}
      reperes={etats.map((e) => ({ cle: `${e.palier.type}-${e.palier.montant}`, nom: nomPalier(e.palier), montant: e.palier.montant, atteint: e.atteint }))}
    >
      {refuses.map((e) => (
        <p key={e.palier.montant} className="-mb-3 mt-1 text-[14px]">
          <button
            type="button"
            onClick={() => onAjouter(e.palier.montant)}
            className="min-h-[44px] font-semibold underline underline-offset-[3px]"
          >
            Ajouter mon cadeau
          </button>
          <span className="text-ink-mute">{`\u00a0: ${nomPalier(e.palier)}`}</span>
        </p>
      ))}
      {/* Textes validés par Claude Gestion le 13/10/2026 pour l'échelle Crunch Bar / shaker (lib/paliers/panier). */}
      {(offertsParAchat === 1 || (offertsParAchat > 1 && cadeauSuperieurPerdu)) && (
        <p className={NOTE}>
          {offertsParAchat === 1 ? 'Ta Crunch Bar est offerte.' : 'Tes Crunch Bar sont offertes à la place du shaker.'}
        </p>
      )}
      {horsBase && aCadeaux && prochain?.palier.type === 'cadeau' && (
        <p className={NOTE}>Les cadeaux se calculent sur les compléments et les barres, hors accessoires.</p>
      )}
    </Jauge>
  )
}

const NOTE = 'mt-2 text-[13px] leading-snug text-ink-mute'
