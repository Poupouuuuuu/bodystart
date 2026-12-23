import type { Metadata } from 'next'
import FicheProduit, { metadataFiche } from '@/components/product/v2/FicheProduit'
import { getProducts } from '@/lib/shopify'
import { variantesAutrePrix } from '@/lib/product-variant'

/**
 * Fiche servie derrière /products/x?variant=ID (rewrite de next.config) :
 * liens de Google, pubs Meta, cartes et recherche du site. Avant le 23/12/2026,
 * la variante n'était appliquée qu'après le JavaScript : sur un téléphone lent,
 * 89,90 € affichés 3 s avant 44,90 € (Protimuscle 1 kg). L'adresse visible et
 * l'adresse canonique ne changent pas ; même durée de cache que la fiche.
 */
export const revalidate = 180

// Pré-générées : seulement celles dont le prix diffère de la fiche d'ouverture.
// Les autres (un autre parfum au même prix) le sont à la première visite.
export async function generateStaticParams() {
  try {
    const { nodes } = await getProducts({ first: 250 })
    return nodes.flatMap((p) => variantesAutrePrix(p).map((variante) => ({ handle: p.handle, variante })))
  } catch (err) {
    console.error('[ProductPage] variantes non pré-générées :', err)
    return []
  }
}

type Props = { params: Promise<{ handle: string; variante: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return metadataFiche((await params).handle)
}

export default async function VariantePage({ params }: Props) {
  const { handle, variante } = await params
  return <FicheProduit handle={handle} variante={variante} />
}
