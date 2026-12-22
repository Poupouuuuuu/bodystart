// Interrupteur de la nouvelle cagnotte (règle du 22/12/2026). Éteinte : le site,
// l'ancien moteur et les textes ne changent pas. L'allumer demande l'accord
// écrit de l'utilisateur, l'essai en caisse et la base installée
// (supabase/cagnotte/installer.sql). La variable ne sert qu'aux essais locaux.
const OUVERTE = false

export const CAGNOTTE_OUVERTE = OUVERTE || process.env.NEXT_PUBLIC_CAGNOTTE_OUVERTE === '1'
