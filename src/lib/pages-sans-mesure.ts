// Pages où aucun script tiers de mesure (GA, Meta) ne se charge, même avec
// le consentement (01/12/2026) : choix d'un mot de passe depuis un e-mail
// (lib/lien-compte). Le jeton n'est jamais dans l'adresse ; on n'expose pas
// non plus le formulaire du mot de passe à des scripts tiers.
//
// Pur. Testé dans pages-sans-mesure.test.ts.

const PREFIXES = ['/reset-password']

export function pageSansMesure(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'))
}
