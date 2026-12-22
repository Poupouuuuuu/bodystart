// Interrupteur du programme partenaires (validé le 22/12/2026). S'ouvre après
// la cagnotte, jamais avant : la commission y est versée. L'allumer demande
// l'accord écrit de l'utilisateur, la base installée
// (supabase/cagnotte/partenaires.sql) et le régime des partenaires actuels
// tranché. La variable ne sert qu'aux essais locaux.
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'

const OUVERT = false

export const PARTENAIRES_OUVERTS = CAGNOTTE_OUVERTE && (OUVERT || process.env.NEXT_PUBLIC_PARTENAIRES_OUVERTS === '1')
