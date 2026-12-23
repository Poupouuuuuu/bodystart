// Interrupteur du programme partenaires. OUVERT = false suffit pour l'éteindre :
// page, espace partenaire, e-mails et commissions s'arrêtent. Les codes déjà
// créés gardent leurs −5 % : les couper dans Shopify (remises « Partenaire … »).
// S'ouvre après la cagnotte, jamais avant : la commission y est versée.
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'

const OUVERT = true

export const PARTENAIRES_OUVERTS = CAGNOTTE_OUVERTE && (OUVERT || process.env.NEXT_PUBLIC_PARTENAIRES_OUVERTS === '1')
