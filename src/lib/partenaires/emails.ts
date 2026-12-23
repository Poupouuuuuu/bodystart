// E-mails du programme partenaires (textes de Digital, 22/12/2026). Texte seul :
// aucun champ saisi par un visiteur n'entre dans du HTML. Rien ne part tant que
// le programme est fermé, ni depuis un aperçu.
import { Resend } from 'resend'
import { CONTACT_EMAIL } from '@/lib/store-info'
import { FROM } from '@/lib/stock-alerts/notify'
import { lienCourt } from './lien'
import { PARTENAIRES_OUVERTS } from './ouverture'
import { GENRES, type Genre } from './regles'

export interface Courrier {
  to: string
  subject: string
  text: string
  replyTo?: string
}

const SIGNATURE = '\n\nCordialement\n\nBodyStart Nutrition\n8 rue du Pont des Landes, 78310 Coignières\n07 61 84 75 80'

export const codePret = (p: { prenom: string; email: string; code: string }): Courrier => ({
  to: p.email,
  subject: `Ton code BodyStart est prêt : ${p.code}`,
  text: `Salut ${p.prenom},

Bienvenue dans le programme partenaires BodyStart Nutrition. Ton code sera ${p.code}.

Pour l'activer :
1. Ouvre https://bodystart-nutrition.fr/account?tab=partenaire et connecte-toi avec cette adresse e-mail (tu reçois un code de connexion).
2. Écris ton nom, lis et accepte l'accord de partenariat. Ton code s'active tout de suite.

Ensuite :
- ta communauté a −5 % à chaque achat avec ton code, en boutique à Coignières et sur le site ;
- tu gagnes 5 % de ses achats dans ta cagnotte, 7 % dès 600 € sur 3 mois, 10 % dès 1 500 € ;
- tu suis tes ventes et ton solde dans ton espace client, à jour à chaque achat ;
- ton kit (idées de stories et de posts, visuels, phrases permises) est dans ton espace client.

La seule règle à ne jamais oublier : chaque contenu qui parle de nous porte la mention « Collaboration commerciale avec BodyStart Nutrition », dès le début. C'est la loi.${SIGNATURE}`,
})

export const codeEnPause = (p: { prenom: string; email: string; code: string }): Courrier => ({
  to: p.email,
  subject: 'Ton code BodyStart est en pause',
  text: `Salut ${p.prenom},

Ton code ${p.code} n'a servi à aucun achat depuis 6 mois : on le met en pause. Ta commission déjà gagnée reste dans ta cagnotte, valable jusqu'à sa date. Tu veux le relancer ? Réponds à ce mail ou passe en boutique, on le réactive.${SIGNATURE}`,
})

export const demandeRefusee = (p: { prenom: string; email: string }): Courrier => ({
  to: p.email,
  subject: 'Ta demande de partenariat BodyStart',
  text: `Salut ${p.prenom},

Merci pour ta demande de partenariat. On ne peut pas y donner suite pour le moment : on démarre le programme avec un petit nombre de coachs, de clubs et de salles proches de la boutique.

Tes informations sont effacées dans le mois. Tu peux refaire une demande plus tard sur bodystart-nutrition.fr/partenaires.

Si tu t'entraînes près de Coignières, passe nous voir au comptoir, du lundi au samedi de 11 h à 19 h.${SIGNATURE}`,
})

export const copieAccord = (p: { email: string; code: string }, texte: string): Courrier => ({
  to: p.email,
  subject: `Ton accord de partenariat BodyStart, code ${p.code}`,
  text: `Ton code ${p.code} est actif. Ton lien à partager, qui pose le code tout seul dans le panier : https://${lienCourt(p.code)}\n\nVoici le texte que tu viens d'accepter, à garder.\n\n${texte}${SIGNATURE}`,
})

export const demandeRecue = (d: { prenom: string; genre: Genre; compte: string | null; ville: string | null; email: string; telephone: string | null; code: string }): Courrier => ({
  to: process.env.CONTACT_EMAIL_TO ?? CONTACT_EMAIL,
  replyTo: d.email,
  subject: `Demande de code partenaire : ${d.code}`,
  text: `${d.prenom}, ${GENRES[d.genre].toLowerCase()}${d.ville ? `, ${d.ville}` : ''}
Compte ou site : ${d.compte ?? 'non précisé'}
E-mail : ${d.email}
Téléphone : ${d.telephone ?? 'non précisé'}
Code demandé : ${d.code}

À valider ou refuser dans l'espace client de l'équipe, rubrique Partenaires.`,
})

/** Un partenaire a accepté l'accord, mais son code n'est pas actif. */
export const accordEnPanne = (p: { email: string; raison: string }): Courrier => ({
  to: process.env.CONTACT_EMAIL_TO ?? CONTACT_EMAIL,
  replyTo: p.email,
  subject: "À regarder : un code partenaire ne s'est pas activé",
  text: `${p.email} a voulu accepter l'accord et ça n'a pas marché. Son code n'est pas actif et son écran le lui dit.

Raison technique : ${p.raison.slice(0, 300)}

À faire : dans Shopify, vérifie que la remise « Partenaire » suivie de son code est absente ou coupée, puis transmets ce message au Claude du site.`,
})

/** Vrai si l'e-mail est parti. Un échec est rendu, pas levé : l'appelant décide. */
export async function envoyer(c: Courrier): Promise<boolean> {
  if (!PARTENAIRES_OUVERTS || process.env.VERCEL_ENV !== 'production') return false
  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: FROM, to: c.to, subject: c.subject, text: c.text, ...(c.replyTo ? { replyTo: c.replyTo } : {}) })
    if (error) throw new Error(error.message)
    return true
  } catch (err) {
    console.error('[partenaires] e-mail non parti :', err)
    return false
  }
}
