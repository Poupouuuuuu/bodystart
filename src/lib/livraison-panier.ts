// Livraison dans le tiroir panier (25/12/2026) : deux seuils, un pour le point
// relais, un pour le domicile. Montants de lib/shipping. Pur, sans réseau, testé.
import type { EtatPalier } from './paliers'
import { COLISSIMO, POINT_RELAIS, PRIX_RELAIS } from './shipping'

export const SEUIL_RELAIS = POINT_RELAIS.freeFromCents! / 100
export const SEUIL_DOMICILE = COLISSIMO.freeFromCents! / 100
const arrondi = (n: number) => Math.round(n * 100) / 100

/** Les deux seuils, au format des paliers : même suggestion d'article que pour un cadeau. */
export function paliersLivraison(base: number): EtatPalier[] {
  return [
    { montant: SEUIL_RELAIS, libelle: 'Point relais offert', accroche: 'le point relais offert' },
    { montant: SEUIL_DOMICILE, libelle: 'Domicile offert', accroche: 'le domicile offert' },
  ].map((p) => {
    const reste = arrondi(Math.max(0, p.montant - base))
    return { palier: { ...p, type: 'livraison' as const }, base, atteint: reste === 0, reste, variantesDispo: [], lignes: [], refuse: false, nonAccorde: false, parAchat: 0 }
  })
}

/** Phrase au-dessus de la barre : `reste` se place entre `avant` et `apres`. */
export function phraseLivraison(base: number): { avant: string; reste: number | null; apres: string } {
  if (base >= SEUIL_DOMICILE) return { avant: 'Livraison offerte.', reste: null, apres: '' }
  if (base >= SEUIL_RELAIS) return { avant: 'Point relais offert. Plus que ', reste: arrondi(SEUIL_DOMICILE - base), apres: ' pour le domicile.' }
  return { avant: 'Plus que ', reste: arrondi(SEUIL_RELAIS - base), apres: ' pour le point relais offert.' }
}

/** Ligne « Livraison » au-dessus du total. */
export function coutLivraison(base: number): string {
  if (base >= SEUIL_DOMICILE) return 'offerte'
  if (base >= SEUIL_RELAIS) return 'offerte en point relais'
  return `dès ${PRIX_RELAIS}, ou retrait gratuit`
}

/** Sous « Commander » : le nom de l'onglet est celui de l'écran de paiement Shopify. */
export const aideRelais = (base: number): string =>
  `Point relais ${base >= SEUIL_RELAIS ? 'offert' : `à ${PRIX_RELAIS}`}\u00a0: à l’étape suivante, onglet\u00a0«\u00a0Point\u00a0de\u00a0retrait\u00a0».`

/** Barre protéinée proposée quand elle coûte moins que le point relais (/api/cross-sell). */
export interface Barre {
  variantId: string
  nom: string
  parfum: string
  image: string | null
  price: string
  currency: string
}

/**
 * La barre fait-elle atteindre le point relais offert ? Jamais promis si elle ne
 * suffit pas, si elle coûte plus que le port, ni avec une remise au panier (un code
 * en pourcentage la réduirait aussi : le compte tomberait à côté).
 */
export function barreUtile(barre: Barre | null | undefined, base: number, remises: number): Barre | null {
  if (!barre || remises > 0) return null
  const prix = Number(barre.price)
  const reste = arrondi(SEUIL_RELAIS - base)
  return reste > 0 && prix > 0 && prix < POINT_RELAIS.priceCents / 100 && prix + 0.001 >= reste ? barre : null
}
