// Relier à un compte du site une cagnotte née en boutique. Côté serveur.
//   - par l'e-mail donné sur /caisse (activation, me/enroll) ;
//   - par un ticket (me/ticket).
// Dans les deux cas, le client est connecté avec un code reçu par e-mail et
// retape son mobile : l'e-mail d'un autre, tapé au comptoir, ne mène à rien.
import type { SupabaseClient } from '@supabase/supabase-js'
import { CONNEXION_PAR_CODE } from '@/lib/connexion-code/config'
import { PREFIXE_FICHE } from '@/lib/loyalty/phone'
import { rattraperSansBloquer } from './avant-activation'
import { synchroniserBons, synchroniserDiamant } from './bons'
import { cagnotteParTelephone } from './fiches'
import { adherer } from './moteur'
import { oublierOuverture, preuveOuverture } from './ouverture-caisse'

export type CagnotteARelier = { id: string; phone: string; email: string | null; first_name: string; shopify_customer_id: string | null; shopify_caisse_id: string | null }
type Compte = { id: string; email: string; firstName: string }

export const gidClient = (id: string | null) => (id ? `gid://shopify/Customer/${id.split('/').pop()}` : null)
export const cagnotteARelier = (client: SupabaseClient, e164: string) =>
  cagnotteParTelephone<CagnotteARelier>(client, e164, 'id, phone, email, first_name, shopify_customer_id, shopify_caisse_id')

/** Fiche de caisse d'une cagnotte qui n'a encore ni compte en ligne, ni l'e-mail de quelqu'un d'autre. */
function ficheLibre(c: CagnotteARelier, compte: Compte): string | null {
  const enLigne = gidClient(c.shopify_customer_id)
  const fiche = gidClient(c.shopify_caisse_id) ?? enLigne
  const autreEmail = !!c.email && c.email.toLowerCase() !== compte.email.toLowerCase()
  return (enLigne && enLigne !== fiche) || autreEmail ? null : fiche
}

/** Ticket d'un achat ajouté par /caisse, donc sans client dans Shopify : seulement celui qui a ouvert cette cagnotte. */
export async function ficheParVenteCaisse(c: CagnotteARelier, compte: Compte, vente: string): Promise<string | null> {
  const fiche = ficheLibre(c, compte)
  return fiche && (await preuveOuverture(c.id, { vente })) ? fiche : null
}

/** Les deux fiches Shopify comptent alors pour cette cagnotte. Nombre de commandes du site ajoutées, ou null si la base refuse. */
export async function relierAuCompte(client: SupabaseClient, c: CagnotteARelier, compte: Compte, fiche: string, e164: string): Promise<number | null> {
  const { error } = await client
    .from('loyalty_customers')
    .update({
      shopify_customer_id: compte.id,
      shopify_caisse_id: fiche,
      email: c.email ?? (compte.email || null),
      first_name: c.first_name || compte.firstName,
      ...(c.phone.startsWith(PREFIXE_FICHE) ? { phone: e164 } : {}),
      bon_max_cents: -1, // les étiquettes de bons partent aussi sur la nouvelle fiche
    })
    .eq('id', c.id)
  if (error?.code === '23505') return null
  if (error) throw new Error(error.message)
  await oublierOuverture(c.id)
  await adherer(client, c.id, 'site')
  await synchroniserBons(client, [c.id])
  await synchroniserDiamant(client, [c.id])
  // Commandes du site des 30 derniers jours, passées avant de relier ce compte.
  return rattraperSansBloquer(client, compte.id, c.id)
}

/**
 * Activation : ce mobile a ouvert une cagnotte sur /caisse avec l'e-mail de ce
 * compte. Null : non, l'activation suit son cours. La connexion par mot de passe
 * ne prouve pas l'e-mail : jamais avec elle.
 */
export async function retrouverParEmail(client: SupabaseClient, compte: Compte, e164: string): Promise<number | null> {
  if (!CONNEXION_PAR_CODE || !compte.email) return null
  const c = await cagnotteARelier(client, e164)
  const fiche = c && ficheLibre(c, compte)
  if (!fiche || !(await preuveOuverture(c.id, { email: compte.email }))) return null
  return relierAuCompte(client, c, compte, fiche, e164)
}
