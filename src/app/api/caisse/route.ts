// « Ajoute cet achat à ta cagnotte » (QR au comptoir). POST { prenom, mobile, montant, email? }.
// L'e-mail n'est ni cherché, ni comparé, ni écrit sur une fiche : la réponse est la
// même quel qu'il soit. Il sert plus tard, à la première connexion (ouverture-caisse).
// Un refus ne dit jamais ce qui ne va pas, sauf un champ mal rempli ou la limite atteinte.
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { estApercu, refusApercu } from '@/lib/apercu'
import { ajouterAchat, enCents } from '@/lib/fidelite/caisse'
import { ajoutPermis, compterAjout, essaiPermis, ipPermise } from '@/lib/fidelite/caisse-limites'
import { noterOuverture } from '@/lib/fidelite/ouverture-caisse'
import { noterAlerte, texteErreur } from '@/lib/fidelite/journal'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { normalizeToE164 } from '@/lib/loyalty/phone'
import { getLoyaltyAdminClient } from '@/lib/loyalty/supabase-admin'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// La recherche attend la vente jusqu'à 15 secondes.
export const maxDuration = 30

const Corps = z.object({
  prenom: z.string().trim().regex(/^\p{L}[\p{L}\p{M}'’ .-]{0,39}$/u),
  mobile: z.string().min(5).max(32),
  montant: z.string().trim().regex(/^\d{1,5}([.,]\d{1,2})?\s?€?$/),
  email: z.union([z.literal(''), z.string().trim().email().max(254)]).optional(),
})

const reponse = (corps: object, status = 200) => NextResponse.json(corps, { status, headers: { 'Cache-Control': 'private, no-store' } })
const introuvable = () => reponse({ error: 'introuvable' }, 409)
const noter = (resultat: string, commande?: string) => noterAlerte('caisse', { ...(commande ? { commande } : {}), resultat })

export async function POST(req: NextRequest) {
  if (estApercu()) return refusApercu()
  if (!CAGNOTTE_OUVERTE) return reponse({ error: 'fermee' }, 404)
  try {
    if (!(await ipPermise(req))) return reponse({ error: 'trop_d_essais' }, 429)
    const corps = Corps.safeParse(await req.json().catch(() => null))
    if (!corps.success) return reponse({ error: String(corps.error.issues[0]?.path[0] ?? 'corps') }, 400)
    const e164 = normalizeToE164(corps.data.mobile)
    if (!e164) return reponse({ error: 'mobile' }, 400)
    if (!(await essaiPermis(e164))) {
      noter('refus : trop d’essais')
      return reponse({ error: 'trop_d_essais' }, 429)
    }
    const permis = await ajoutPermis(e164)
    const r = await ajouterAchat(getLoyaltyAdminClient(), { prenom: corps.data.prenom, e164, cents: enCents(corps.data.montant) }, { permis })
    switch (r.issue) {
      case 'ajoute':
        await compterAjout(e164).catch((err) => console.error('[caisse] compteur', err))
        if (r.ouverte) await noterOuverture(r.ouverte, { vente: r.commande, email: corps.data.email }).catch((err) => console.error('[caisse] ouverture', err))
        noter(r.ventesPossibles > 1 ? `crédité, ${r.ventesPossibles} ventes au même montant` : 'crédité', r.commande)
        return reponse({ gainCents: r.gainCents, bonusCents: r.bonusCents, vente: r.numero })
      case 'deja':
        noter('déjà ajouté')
        return reponse({ error: 'deja' }, 409)
      case 'coupee':
        return reponse({ error: 'fermee' }, 404)
      case 'numero_refuse':
        noter('refus : numéro non accepté par Shopify')
        return reponse({ error: 'mobile' }, 400)
      case 'limite':
        // Seulement quand la vente existe à ce montant : lib/fidelite/caisse, ajouterAchat.
        noter('refus : un achat par jour, trois par mois')
        return reponse({ error: 'limite' }, 409)
      default:
        noter('refus : aucune vente à ce montant')
        return introuvable()
    }
  } catch (err) {
    noter(texteErreur(err))
    console.error('[caisse]', err)
    return reponse({ error: 'indisponible' }, 500)
  }
}
