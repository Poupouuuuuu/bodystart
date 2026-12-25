import type { Metadata } from 'next'
import Link from 'next/link'
import { rechercherProduits, rechercherProduitsProches, type ResultatRecherche } from '@/lib/shopify/recherche'
import { ProductCardShop } from '@/components/product/ProductCardShop'
import AutresEnBoutique from '@/components/liste/AutresEnBoutique'
import { rechercheEnBoutique } from '@/lib/en-boutique'
import SearchBar from '@/components/ui/SearchBar'
import { PackageSearch } from 'lucide-react'
import { buildPageMetadata } from '@/lib/seo'
import { RAYONS_MENU } from '@/lib/menu'
import { pagesTrouvees } from '@/lib/recherche-pages'

// Page noindex : pas d'interet SEO (resultats varient par query, page mince).
export const metadata: Metadata = buildPageMetadata({
  path: '/search',
  title: 'Recherche',
  description: 'Cherche parmi tous les produits BodyStart Nutrition.',
  noIndex: true,
})

/** Plafond d'affichage (une recherche très large, comme « eric favre », reste lisible). */
const MAX_RESULTATS = 96

const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 bg-fresh text-white font-semibold text-[15px] px-7 py-3.5 rounded-full transition-colors hover:bg-fresh-deep'

const PASTILLE =
  'inline-flex min-h-[44px] items-center rounded-full border border-ligne bg-white px-5 text-[15px] font-semibold text-ink hover:border-ink'

/** 2 colonnes dès le mobile, même densité que /products et l'accueil. */
function Grille({ resultats }: { resultats: ResultatRecherche[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-grille gap-y-7 md:grid-cols-3 md:gap-y-[34px] min-[1061px]:grid-cols-4">
      {resultats.map(({ produit, varianteId, varianteTitre }, i) => (
        <ProductCardShop
          key={produit.id}
          product={produit}
          varianteId={varianteId}
          parfum={varianteTitre}
          prioritaire={i < 2}
        />
      ))}
    </div>
  )
}

interface SearchPageProps {
  // async depuis Next 15 : searchParams est une Promise.
  searchParams: Promise<{ q?: string }>
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const { q: rawQ } = await searchParams
  const q = rawQ?.trim() ?? ''

  let results: ResultatRecherche[] = []
  let count = 0
  let corrigee: string | null = null
  let proches: Awaited<ReturnType<typeof rechercherProduitsProches>> = null
  const pages = pagesTrouvees(q)
  if (q) {
    try {
      // Moteur du site (lib/recherche) : accents ignorés, rayon nommé
      // d'abord, en stock avant les ruptures, accessoires après.
      const r = await rechercherProduits(q, MAX_RESULTATS)
      results = r.resultats
      count = r.total
      corrigee = r.corrigee
      // « gainer fraise » : pas de gainer à la fraise, mais des gainers.
      if (count === 0) proches = await rechercherProduitsProches(q, 24)
    } catch {
      // Shopify non configuré
    }
  }

  return (
    <div className="min-h-screen bg-canvas">
      {/* Hero */}
      <div>
        <div className="pleine-largeur pt-6 md:pt-10">
          {q && <p className="mb-2 text-[14px] text-ink-mute">Recherche</p>}
          <h1 className="text-[32px] md:text-[40px] text-spruce">
            {q ? (
              <>&laquo; {q} &raquo;</>
            ) : (
              'Recherche'
            )}
          </h1>
          {/* Faute de frappe corrigée : on dit ce qu'on a cherché à la place. */}
          {corrigee && (
            <p className="mt-3 text-[17px] text-ink">
              Résultats pour &laquo;&nbsp;<strong className="font-[650]">{corrigee}</strong>&nbsp;&raquo;
            </p>
          )}
          {q && (count > 0 || (!proches && pages.length === 0)) && (
            <p className="text-ink-mute mt-3">
              {count > 0
                ? `${count} résultat${count > 1 ? 's' : ''} trouvé${count > 1 ? 's' : ''}`
                : 'Aucun résultat'}
            </p>
          )}
        </div>
      </div>

      {/* Barre de recherche */}
      <div className="pleine-largeur py-6">
        <SearchBar initialQuery={q} className="max-w-2xl" />
        {pages.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-2.5" aria-label="Pages du site">
            {pages.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={PASTILLE}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Résultats */}
      <div className="pleine-largeur pb-16">
        {!q ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 rounded-full bg-sage flex items-center justify-center mb-6">
              <PackageSearch className="w-8 h-8 text-spruce" />
            </div>
            <p className="font-display text-[18px] md:text-[20px] font-bold text-spruce tracking-tight">
              Tape un mot pour trouver un produit
            </p>
            <p className="text-ink-mute text-sm mt-2">
              Ex : &laquo; whey &raquo;, &laquo; créatine &raquo;, &laquo; prise de muscle &raquo;
            </p>
            <Link href="/products" className={`${BTN_PRIMARY} mt-8`}>
              Voir tous les produits
            </Link>
          </div>
        ) : count > 0 ? (
          <Grille resultats={results} />
        ) : proches ? (
          <>
            <p className="mb-6 text-[16px] leading-[1.6] text-ink">
              Rien ne répond à toute ta recherche. Voici ce qu&apos;on a pour &laquo;&nbsp;{proches.mots}&nbsp;&raquo;.
            </p>
            <Grille resultats={proches.resultats} />
          </>
        ) : (
          <>
            <p className="text-[16px] leading-[1.6] text-ink">
              {pages.length > 0 ? 'Aucun produit à ce nom.' : 'Aucun produit à ce nom. Essaie un autre mot, ou pars d’un rayon.'}
            </p>
            <ul className="mt-5 flex flex-wrap gap-2.5" aria-label="Rayons">
              {RAYONS_MENU.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={PASTILLE}>
                    {l.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/conseil" className={PASTILLE}>
                  Aide-moi à choisir
                </Link>
              </li>
            </ul>
          </>
        )}
      </div>

      {rechercheEnBoutique(q) && <AutresEnBoutique />}
    </div>
  )
}
