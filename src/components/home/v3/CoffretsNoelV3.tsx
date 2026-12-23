import RangeePacks from '@/components/home/RangeePacks'
import { COFFRETS_CHEMIN, COFFRETS_LIBELLE } from '@/lib/coffrets'
import type { ShopifyProduct } from '@/lib/shopify/types'

/** Bloc « Coffrets de Noël » de l'accueil, du 2/11 au 24/12 16 h (heure de Paris). */
export default function CoffretsNoelV3({ coffrets }: { coffrets: ShopifyProduct[] }) {
  return (
    <RangeePacks
      produits={coffrets}
      textes={{
        surTitre: 'Idées cadeaux',
        titre: COFFRETS_LIBELLE,
        texte: "Composés au comptoir avec des produits qu'on conseille tous les jours, du plus gourmand au plus complet.",
        lien: COFFRETS_CHEMIN,
        libelleLien: 'Voir les coffrets',
      }}
    />
  )
}
