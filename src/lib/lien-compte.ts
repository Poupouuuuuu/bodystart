// Lien « choisir un mot de passe » des e-mails Shopify (01/12/2026).
//
// La boutique est en « nouveaux comptes clients » et son domaine principal
// est le domaine myshopify : les liens des e-mails « Réinitialisation du mot
// de passe » et « Invitation au compte client » menaient à l'espace client
// Shopify, où ils ne servent à rien. Les modèles d'e-mail envoient
// maintenant vers /reset-password/lien?url=<lien Shopify>.
//
// Parcours : /reset-password/lien vérifie le lien, le range dans un cookie
// httpOnly et redirige vers /reset-password, sans le jeton dans l'adresse
// (ni GA, ni Meta, ni Referer ne le voient). Le mot de passe est posé côté
// serveur par /api/compte/mot-de-passe (customerResetByUrl ou
// customerActivateByUrl de l'API Storefront).
//
// Pur, sans réseau. Testé dans lien-compte.test.ts.

export type TypeLienCompte = 'reset' | 'activate'

export interface LienCompte {
  type: TypeLienCompte
  /** Lien Shopify nettoyé (origine + chemin), tel que les mutations l'attendent. */
  url: string
}

export const COOKIE_LIEN_COMPTE = 'bs-lien-compte'
/** Durée du cookie : le temps de choisir un mot de passe, pas plus. */
export const DUREE_COOKIE_LIEN_COMPTE_S = 60 * 60

/**
 * Liste blanche exacte des hôtes acceptés : le domaine myshopify de la
 * boutique (domaine principal Shopify, celui des liens des e-mails) et le
 * site. Aucun autre domaine, même en .myshopify.com.
 */
export const HOTES_LIEN_COMPTE: ReadonlySet<string> = new Set([
  'bodystart-nutrition-2.myshopify.com',
  'bodystart-nutrition.fr',
  'www.bodystart-nutrition.fr',
])
const CHEMIN = /^\/account\/(reset|activate)\/(\d{1,20})\/([A-Za-z0-9-]{8,200})\/?$/

/**
 * Lien Shopify valide (https, hôte de HOTES_LIEN_COMPTE, chemin
 * /account/reset/<id>/<jeton> ou /account/activate/<id>/<jeton>), ou null.
 * Le jeton lui-même n'est vérifié que par Shopify.
 */
export function lireLienCompte(brut: string | null | undefined): LienCompte | null {
  if (!brut || brut.length > 600) return null
  let u: URL
  try {
    u = new URL(brut)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null
  const hote = u.hostname.toLowerCase()
  if (!HOTES_LIEN_COMPTE.has(hote)) return null
  const m = CHEMIN.exec(u.pathname)
  if (!m) return null
  const type = m[1] as TypeLienCompte
  return { type, url: `https://${hote}/account/${type}/${m[2]}/${m[3]}` }
}
