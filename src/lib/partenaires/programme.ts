// Vie d'un partenaire : demande, validation par l'équipe, accord accepté dans
// l'espace client, ventes, pause. Côté serveur, réservé au service_role.
import type { SupabaseClient } from '@supabase/supabase-js'
import { synchroniserBons } from '@/lib/fidelite/bons'
import { texteAccord, VERSION_ACCORD, type ChampsAccord } from './accord'
import { basculerCode, codeLibre, creerCode } from './codes-shopify'
import { codeEnPause, codePret, copieAccord, demandeRecue, demandeRefusee, envoyer } from './emails'
import { palierSuivant, PAUSE_MOIS, refusCode, tauxPour, type Genre, type Statut } from './regles'

export type Refus = 'code_pris' | 'code_refuse' | 'introuvable' | 'cagnotte'
export class RefusPartenaire extends Error {
  constructor(readonly raison: Refus) {
    super(raison)
  }
}

export interface Demande {
  prenom: string
  genre: Genre
  compte: string | null
  ville: string | null
  email: string
  telephone: string | null
  code: string
}

interface Fiche {
  id: string
  statut: Statut
  prenom: string
  /** Vide 5 ans après la fin du partenariat. */
  email: string
  telephone: string | null
  code: string
  taux_min_bp: number
  correction_cents: number
  customer_id: string | null
  shopify_discount_id: string | null
}
const CHAMPS = 'id, statut, prenom, email, telephone, code, taux_min_bp, correction_cents, customer_id, shopify_discount_id'

const exiger = (quoi: string, error: { message: string } | null) => {
  if (error) throw new Error(`[partenaires] ${quoi} : ${error.message}`)
}

/** Nouvelle demande. E-mail déjà connu : rien de plus, et rien ne le dit au visiteur. */
export async function demander(client: SupabaseClient, d: Demande, equipe?: { tauxMinBp: number; correctionCents: number; correctionMotif: string | null }): Promise<'creee' | 'deja_connu'> {
  if (refusCode(d.code)) throw new RefusPartenaire('code_refuse')
  const { error } = await client.from('partenaires').insert({
    ...d,
    ...(equipe ? { taux_min_bp: equipe.tauxMinBp, correction_cents: equipe.correctionCents, correction_motif: equipe.correctionMotif } : {}),
  })
  if (error?.code === '23505') {
    if (error.message.includes('idx_partenaires_email')) return 'deja_connu'
    throw new RefusPartenaire('code_pris')
  }
  exiger('demande', error)
  if (!equipe) await envoyer(demandeRecue(d))
  return 'creee'
}

async function fiche(client: SupabaseClient, id: string, statuts: Statut[]): Promise<Fiche> {
  const { data, error } = await client.from('partenaires').select(CHAMPS).eq('id', id).in('statut', statuts).maybeSingle()
  exiger('fiche', error)
  if (!data) throw new RefusPartenaire('introuvable')
  return data as Fiche
}

/** Change le statut seulement s'il n'a pas bougé entre-temps. */
async function passer(client: SupabaseClient, f: Fiche, valeurs: Record<string, unknown>): Promise<void> {
  const { data, error } = await client.from('partenaires').update(valeurs).eq('id', f.id).eq('statut', f.statut).select('id')
  if (error?.code === '23505') throw new RefusPartenaire('code_pris')
  exiger('mise à jour', error)
  if (!data?.length) throw new RefusPartenaire('introuvable')
}

/** Validation : e-mail « code prêt ». Rejouée sur une fiche validée, elle renvoie l'e-mail. Vrai s'il est parti. */
export async function valider(client: SupabaseClient, id: string, code?: string): Promise<boolean> {
  const f = await fiche(client, id, ['demande', 'valide', 'arrete'])
  if (!f.email) throw new RefusPartenaire('introuvable')
  const choisi = f.shopify_discount_id ? f.code : code || f.code
  if (refusCode(choisi)) throw new RefusPartenaire('code_refuse')
  if (!f.shopify_discount_id && !(await codeLibre(choisi))) throw new RefusPartenaire('code_pris')
  await passer(client, f, { statut: 'valide', code: choisi })
  return envoyer(codePret({ ...f, code: choisi }))
}

/** Demande refusée : effacée tout de suite, puis la personne est prévenue. Vrai si l'e-mail est parti. */
export async function refuser(client: SupabaseClient, id: string): Promise<boolean> {
  const { data, error } = await client.from('partenaires').delete().eq('id', id).eq('statut', 'demande').select('prenom, email')
  exiger('refus', error)
  if (!data?.length) throw new RefusPartenaire('introuvable')
  return envoyer(demandeRefusee(data[0] as { prenom: string; email: string }))
}

export async function suspendre(client: SupabaseClient, id: string, statut: 'pause' | 'arrete'): Promise<void> {
  const f = await fiche(client, id, statut === 'pause' ? ['actif'] : ['valide', 'actif', 'pause'])
  if (f.shopify_discount_id) await basculerCode(f.shopify_discount_id, false)
  // Jamais activé : il n'y a pas eu de partenariat, on ne garde rien.
  if (statut === 'arrete' && !f.customer_id) return exiger('effacement', (await client.from('partenaires').delete().eq('id', f.id).eq('statut', f.statut)).error)
  await passer(client, f, { statut, ...(statut === 'pause' ? { pause_le: new Date().toISOString() } : {}) })
}

export async function reprendre(client: SupabaseClient, id: string): Promise<void> {
  const f = await fiche(client, id, ['pause'])
  await basculerCode(f.shopify_discount_id!, true)
  await passer(client, f, { statut: 'actif', actif_le: new Date().toISOString(), pause_le: null })
}

export interface Vente {
  le: string
  montantCents: number
  commissionCents: number
  tauxBp: number
  enBoutique: boolean
  rembourse: boolean
}
export type Espace =
  | { etat: 'aucun' }
  | { etat: 'accord'; code: string; email: string; telephone: string | null }
  | {
      etat: 'actif' | 'pause'
      code: string
      tauxBp: number
      total3MoisCents: number
      suivant: { tauxBp: number; manqueCents: number } | null
      soldeCents: number
      ventes: Vente[]
    }

/** Fiche du compte connecté : par sa cagnotte, sinon par son e-mail vérifié. */
async function ficheDuCompte(client: SupabaseClient, email: string, customerId: string | null): Promise<Fiche | null> {
  if (customerId) {
    const { data, error } = await client.from('partenaires').select(CHAMPS).eq('customer_id', customerId).in('statut', ['actif', 'pause']).maybeSingle()
    exiger('compte', error)
    if (data) return data as Fiche
  }
  const { data, error } = await client.from('partenaires').select(CHAMPS).eq('email', email.trim().toLowerCase()).eq('statut', 'valide').maybeSingle()
  exiger('e-mail', error)
  return data as Fiche | null
}

export async function lireEspace(client: SupabaseClient, email: string, customerId: string | null, maintenant = new Date()): Promise<Espace> {
  const f = await ficheDuCompte(client, email, customerId)
  if (!f) return { etat: 'aucun' }
  if (f.statut === 'valide') return { etat: 'accord', code: f.code, email: f.email, telephone: f.telephone }
  const [total, lots, ventes] = await Promise.all([
    client.rpc('partenaire_total_3_mois', { p_partenaire_id: f.id }),
    client.from('loyalty_lots').select('remaining_cents').eq('customer_id', f.customer_id!).eq('source', 'partner').gt('remaining_cents', 0).gt('expires_at', maintenant.toISOString()),
    client
      .from('partenaire_ventes')
      .select('vendu_le, canal, base_cents, rembourse_cents, taux_bp, commission_cents, reprise_cents')
      .eq('partenaire_id', f.id)
      .order('vendu_le', { ascending: false })
      .limit(200),
  ])
  for (const r of [total, lots, ventes]) exiger('espace', r.error)
  const total3MoisCents = Number(total.data ?? 0)
  return {
    etat: f.statut as 'actif' | 'pause',
    code: f.code,
    tauxBp: tauxPour(total3MoisCents, f.taux_min_bp),
    total3MoisCents,
    suivant: palierSuivant(total3MoisCents, f.taux_min_bp),
    soldeCents: ((lots.data ?? []) as { remaining_cents: number }[]).reduce((s, l) => s + l.remaining_cents, 0),
    ventes: (
      (ventes.data ?? []) as { vendu_le: string; canal: string; base_cents: number; rembourse_cents: number; taux_bp: number; commission_cents: number; reprise_cents: number }[]
    ).map((v) => ({
      le: v.vendu_le,
      montantCents: v.base_cents - v.rembourse_cents,
      commissionCents: v.commission_cents - v.reprise_cents,
      tauxBp: v.taux_bp,
      enBoutique: v.canal === 'in_store',
      rembourse: v.rembourse_cents > 0,
    })),
  }
}

/**
 * Accord accepté : preuve en base et code en service dans la même opération.
 * Le code Shopify est créé juste avant ; si la base refuse, il est coupé.
 */
export async function accepter(client: SupabaseClient, compte: { email: string; customerId: string | null }, champs: ChampsAccord): Promise<void> {
  const f = await ficheDuCompte(client, compte.email, null)
  if (!f) throw new RefusPartenaire('introuvable')
  if (!compte.customerId) throw new RefusPartenaire('cagnotte')

  let remise = f.shopify_discount_id
  if (!remise) {
    const cree = await creerCode(f.code)
    if ('pris' in cree) throw new RefusPartenaire('code_pris')
    remise = cree.id
  }
  const texte = texteAccord({ ...champs, email: f.email, code: f.code }, new Date())
  try {
    if (!f.shopify_discount_id) exiger('code', (await client.from('partenaires').update({ shopify_discount_id: remise }).eq('id', f.id)).error)
    const { data, error } = await client.rpc('partenaire_activer', {
      p_partenaire_id: f.id,
      p_customer_id: compte.customerId,
      p_discount_id: remise,
      p_version: VERSION_ACCORD,
      p_texte: texte,
      p_champs: champs,
      p_email: f.email,
    })
    exiger('activation', error)
    if (!(data as { active: boolean }).active) return // accepté deux fois : déjà fait
  } catch (err) {
    await basculerCode(remise, false).catch((e) => console.error('[partenaires] code à couper à la main :', e))
    throw err
  }
  if (f.shopify_discount_id) await basculerCode(f.shopify_discount_id, true)
  if (f.correction_cents > 0) await synchroniserBons(client, [compte.customerId])
  await envoyer(copieAccord(f, texte))
}

/** Chaque nuit : 6 mois sans vente, le partenaire est prévenu puis son code mis en pause. */
export async function mettreEnPause(client: SupabaseClient, maintenant = new Date()): Promise<number> {
  const limite = new Date(maintenant)
  limite.setUTCMonth(limite.getUTCMonth() - PAUSE_MOIS)
  const { data, error } = await client.from('partenaires').select(`${CHAMPS}, actif_le, derniere_vente_le, pause_le`).eq('statut', 'actif').lt('actif_le', limite.toISOString())
  exiger('pauses', error)
  let faits = 0
  for (const f of (data ?? []) as (Fiche & { derniere_vente_le: string | null; pause_le: string | null })[]) {
    if (f.derniere_vente_le && Date.parse(f.derniere_vente_le) >= limite.getTime()) continue
    try {
      if (!f.pause_le) {
        // Pas prévenu, pas de pause : on réessaie la nuit suivante.
        if (!(await envoyer(codeEnPause(f)))) continue
        exiger('pause', (await client.from('partenaires').update({ pause_le: maintenant.toISOString() }).eq('id', f.id)).error)
      }
      await suspendre(client, f.id, 'pause')
      faits++
    } catch (err) {
      console.error('[partenaires] pause en retard :', err)
    }
  }
  return faits
}

/** Coordonnées effacées 5 ans après la fin d'un partenariat ; l'accord et les ventes restent (Finances, 22/12/2026). */
export async function purger(client: SupabaseClient): Promise<number> {
  const { data, error } = await client.rpc('partenaire_purger')
  exiger('effacement', error)
  return Number(data ?? 0)
}

/** Commission de l'année au-delà de laquelle l'équipe demande l'adresse complète (Gestion, 23/12/2026). */
export const SEUIL_COORDONNEES_CENTS = 20_000

/** Codes des partenaires qui dépassent ce seuil cette année et n'ont pas donné leur adresse. */
export async function coordonneesADemander(client: SupabaseClient, annee: number): Promise<string[]> {
  const { data, error } = await client.rpc('partenaire_export', { p_annee: annee })
  exiger('coordonnées', error)
  return ((data ?? []) as { code: string; adresse: string | null; credite_cents: number }[])
    .filter((l) => !l.adresse && Number(l.credite_cents) > SEUIL_COORDONNEES_CENTS)
    .flatMap((l) => l.code.split(' + '))
}

/** Code parrain à utiliser, ou null : un partenaire passe par son code partenaire, pas par un code parrain. */
export async function parrainPermis(client: SupabaseClient, code: string | null): Promise<string | null> {
  if (!code) return null
  const { data: membre, error } = await client.from('loyalty_customers').select('id').eq('referral_code', code).maybeSingle()
  exiger('parrain', error)
  return membre && (await estPartenaire(client, (membre as { id: string }).id)) ? null : code
}

export async function estPartenaire(client: SupabaseClient, customerId: string): Promise<boolean> {
  const { count, error } = await client.from('partenaires').select('id', { count: 'exact', head: true }).eq('customer_id', customerId).in('statut', ['actif', 'pause'])
  exiger('statut', error)
  return !!count
}

/** Export annuel par bénéficiaire (DAS2), à ouvrir dans un tableur. */
export async function exportAnnuel(client: SupabaseClient, annee: number): Promise<string> {
  const { data, error } = await client.rpc('partenaire_export', { p_annee: annee })
  exiger('export', error)
  const euros = (c: number) => (c / 100).toFixed(2).replace('.', ',')
  // Texte saisi par le partenaire : jamais lu comme une formule.
  const texte = (v: string | null) => `"${(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`
  const lignes = (data ?? []) as { code: string; nom: string; adresse: string | null; pays: string | null; siret: string | null; ventes: number; credite_cents: number; utilise_cents: number }[]
  return `\ufeff${[
    `Année;Code;Nom;Adresse;Pays;SIRET;Ventes;Commission créditée (€);Commission utilisée (€)`,
    ...lignes.map((l) => [annee, l.code, texte(l.nom), texte(l.adresse), texte(l.pays), texte(l.siret), l.ventes, euros(l.credite_cents), euros(l.utilise_cents)].join(';')),
  ].join('\r\n')}\r\n`
}
