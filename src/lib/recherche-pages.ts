// Pages du site proposées dans la recherche : « cagnotte », « retour » ou
// « horaires » ne sont pas des produits (visite d'essai du 24/12/2026 :
// « Aucun résultat » sur « cagnotte », alors que le site en parle partout).
import { CAGNOTTE_OUVERTE } from './fidelite/ouverture'
import { LIEN_CAGNOTTE, type LienMenu } from './menu'
import { motsRecherche } from './recherche'

const PAGES: (LienMenu & { mots: string })[] = [
  ...(CAGNOTTE_OUVERTE ? [{ ...LIEN_CAGNOTTE, mots: 'cagnotte fidelite points bon bons avantages' }] : []),
  { label: 'Parrainage', href: '/parrainage', mots: 'parrainage parrainer parrain filleul' },
  { label: 'Livraison et retours', href: '/livraison', mots: 'livraison colis delai relais mondial relay chronopost colissimo domicile retour retours remboursement retrait' },
  { label: 'La boutique à Coignières', href: '/stores', mots: 'boutique magasin adresse horaire horaires ouverture coignieres parking' },
  { label: 'Aide-moi à choisir', href: '/conseil', mots: 'conseil conseils choisir debutant debuter aide' },
  { label: 'Questions fréquentes', href: '/faq', mots: 'faq question questions paiement' },
]
const INDEX = PAGES.map(({ mots, ...lien }) => ({ lien, mots: new Set(motsRecherche(mots)) }))

/** Pages qui répondent à au moins un mot de la recherche. */
export function pagesTrouvees(q: string): LienMenu[] {
  const termes = motsRecherche(q)
  return INDEX.filter((p) => termes.some((t) => p.mots.has(t))).map((p) => p.lien)
}
