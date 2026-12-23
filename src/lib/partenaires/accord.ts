// Accord de partenariat, texte de Digital du 22/12/2026. Toute modification
// demande une nouvelle version : le texte accepté est gardé tel quel en base.
export const VERSION_ACCORD = 1

export interface ChampsAccord {
  /** Nom et prénom, ou raison sociale. */
  nom: string
  /** Facultative : demandée plus tard, à partir de 200 € de commission dans l'année. */
  adresse: string | null
  /** Pays de résidence fiscale. */
  pays: string
  siret: string | null
}

export interface SectionAccord {
  titre: string
  lignes: string[]
}

export function accord(c: ChampsAccord & { email: string; code: string }): SectionAccord[] {
  return [
    {
      titre: '1. Les parties',
      lignes: [
        'BODYSTART NUTRITION, SASU au capital de 500 €, RCS Versailles 909 197 469, 8 rue du Pont des Landes, 78310 Coignières, France. Adresse électronique : contact@bodystart-nutrition.fr. Résidence fiscale : France. Représentée par son président. Ci-après « BodyStart ».',
        `${[c.nom, c.adresse, c.email].filter(Boolean).join(', ')}, résidence fiscale : ${c.pays}.${c.siret ? ` Numéro SIRET : ${c.siret}.` : ''} Le Partenaire déclare avoir 18 ans ou plus. Ci-après « le Partenaire ».`,
      ],
    },
    {
      titre: '2. Ce que fait le Partenaire',
      lignes: [
        `Le Partenaire recommande BodyStart à son public (élèves, adhérents, abonnés) en ligne ou de vive voix. Il le fait librement, sans quota de publications ni de ventes. Un code personnel lui est attribué : ${c.code}.`,
      ],
    },
    {
      titre: '3. Ce que reçoit le Partenaire',
      lignes: [
        'Les clients qui utilisent son code ont −5 % à chaque achat, en boutique et sur bodystart-nutrition.fr, hors livraison et cartes cadeaux.',
        'Le Partenaire reçoit une commission, créditée sur sa cagnotte BodyStart (article 13 des CGV), calculée sur le montant payé par ces clients, hors livraison et cartes cadeaux, sans compter ses propres achats ; un achat remboursé est retiré : 5 % ; 7 % dès 600 € de ventes sur les 3 derniers mois ; 10 % dès 1 500 €.',
        "La commission est créditée à chaque vente et figure, avec le détail des ventes, dans l'espace client du Partenaire, à jour à chaque achat. Elle s'utilise par bons de 5, 10 ou 20 €, en boutique et sur le site, selon l'article 13.5 des CGV. Par dérogation à l'article 13.6, elle reste valable jusqu'au 31 décembre de l'année qui suit son crédit. Elle ne s'échange pas contre de l'argent.",
        "Le Partenaire est informé que cette commission est un revenu, qu'il lui appartient de déclarer. BodyStart tient un registre des commissions créditées et fait les déclarations prévues par la loi.",
      ],
    },
    {
      titre: '4. Droits et obligations',
      lignes: [
        'Mention obligatoire. Chaque contenu en ligne qui parle de BodyStart porte la mention « Collaboration commerciale avec BodyStart Nutrition » (ou « Publicité »), dès le début et bien visible pendant toute sa durée. Identifier le compte de BodyStart ne suffit pas.',
        "Santé. Le Partenaire n'attribue aux produits aucune propriété de prévenir, soigner ou guérir une maladie, et ne promet aucun résultat chiffré. Il utilise les phrases autorisées de la fiche remise par BodyStart. Il ne montre pas les boosters ni les brûleurs dans ses contenus.",
        "Rien de faux. Il ne parle que de produits qu'il connaît. Il n'annonce pas d'autre réduction que son code.",
        "Images et contenus. Le Partenaire reste propriétaire de ses contenus. Il autorise BodyStart à les partager sur ses propres comptes (Instagram, site), en le citant, pendant la durée de l'accord et 12 mois après. Il peut retirer cette autorisation par écrit. BodyStart lui fournit des visuels qu'il peut utiliser librement pendant l'accord.",
        "BodyStart tient à jour dans l'espace client du Partenaire le relevé des ventes du code et de la commission créditée, répond aux questions du Partenaire et le prévient de toute modification des taux, un mois à l'avance.",
      ],
    },
    {
      titre: '5. Durée, fin, droit applicable',
      lignes: [
        "L'accord commence à son acceptation, pour une durée indéterminée. Chacun peut y mettre fin à tout moment par simple message écrit. La commission déjà gagnée reste valable.",
        'Un code sans aucune vente pendant 6 mois est mis en pause, après un message au Partenaire.',
        "BodyStart peut suspendre le code immédiatement en cas de manquement à l'article 4.",
        "Le public visé étant en France, l'accord est soumis au droit français : Code de la consommation, Code de la propriété intellectuelle et loi n° 2023-451 du 9 juin 2023.",
      ],
    },
  ]
}

/** Texte exact gardé en base et envoyé par e-mail, avec la date et la version. */
export function texteAccord(c: ChampsAccord & { email: string; code: string }, accepteLe: Date): string {
  const quand = accepteLe.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'medium' })
  return [
    'ACCORD DE PARTENARIAT',
    ...accord(c).map((s) => [s.titre, ...s.lignes.map((l) => `- ${l}`)].join('\n')),
    `Accepté en ligne dans l'espace client le ${quand} (heure de Paris), version ${VERSION_ACCORD}.`,
  ].join('\n\n')
}
