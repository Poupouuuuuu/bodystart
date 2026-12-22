import Link from 'next/link'
import ListeLiens from '@/components/liste/ListeLiens'
import ListeProduits from '@/components/liste/ListeProduits'
import TableauComparatif from '@/components/liste/TableauComparatif'
import TeteListe from '@/components/liste/TeteListe'
import { ProductCardShop } from '@/components/product/ProductCardShop'
import { descriptionSousRayon, SOUS_RAYONS, type SousRayon } from '@/lib/sous-rayons'
import { contenuSousRayon } from '@/lib/shopify/sous-rayon'
import { frenchSpacing } from '@/lib/typo'

const TITRE_SECTION = 'text-[clamp(30px,3.6vw,46px)]'
const LIEN = 'underline underline-offset-[3px]'

/**
 * Page d'une famille de protéines (lib/sous-rayons) : réponse directe, produits,
 * tableau comparatif, questions. Tout ce qui touche au stock suit les fiches ;
 * rayon vide, la page garde son texte, ses guides et propose d'autres protéines.
 */
export default async function PageSousRayon({ sousRayon: sr, siteUrl }: { sousRayon: SousRayon; siteUrl: string }) {
  const { produits, enStock, lignes, proches } = await contenuSousRayon(sr)
  const comparable = lignes.length > 1
  const url = `${siteUrl}/categories/${sr.slug}`
  const jsonLd = [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: siteUrl },
        { '@type': 'ListItem', position: 2, name: 'Protéines', item: `${siteUrl}/categories/proteines` },
        { '@type': 'ListItem', position: 3, name: sr.label, item: url },
      ],
    },
    {
      '@type': 'CollectionPage',
      name: sr.h1,
      description: descriptionSousRayon(sr, [], comparable),
      url,
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: produits.length,
        itemListElement: produits.map((p, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: p.title,
          url: `${siteUrl}/products/${p.handle}`,
        })),
      },
    },
    // Mot pour mot les questions affichées plus bas (règle Google).
    {
      '@type': 'FAQPage',
      mainEntity: sr.faq.map(({ q, a }) => ({
        '@type': 'Question',
        name: frenchSpacing(q),
        acceptedAnswer: { '@type': 'Answer', text: frenchSpacing(a) },
      })),
    },
  ]

  const suite = comparable
    ? `Voici ${sr.pluriel} en stock à Coignières, ${sr.comparaison}.`
    : enStock > 0
      ? `En stock à Coignières en ce moment : ${enStock === 1 ? 'un produit' : `${enStock} produits`}.`
      : 'Tout est épuisé pour le moment : appelle-nous pour la prochaine arrivée, ou regarde les protéines en stock juste en dessous.'

  return (
    <div className="pb-[clamp(44px,5vw,76px)]">
      {jsonLd.map((d) => (
        <script
          key={d['@type']}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', ...d }) }}
        />
      ))}

      <TeteListe
        fil={[{ label: 'Accueil', href: '/' }, { label: 'Protéines', href: '/categories/proteines' }, { label: sr.label }]}
        titre={sr.h1}
      />
      <p className="pleine-largeur mt-4 text-[clamp(17px,1.35vw,20px)] leading-[1.5]">
        <span className="block max-w-[62ch]">
          {frenchSpacing(sr.definition)} {frenchSpacing(suite)}
        </span>
      </p>

      {produits.length > 0 && (
        <>
          <h2 className="sr-only">
            {sr.label} : {produits.length === 1 ? '1 produit' : `${produits.length} produits`}
          </h2>
          <ListeProduits produits={produits} rayon="proteines" uneFamille />
        </>
      )}
      {proches.length > 0 && (
        <section aria-labelledby="proches" className="pleine-largeur pt-[clamp(44px,5vw,76px)]">
          <h2 id="proches" className={TITRE_SECTION}>
            D&apos;autres protéines en stock
          </h2>
          <div className="mt-5 grid grid-cols-2 gap-x-[3px] gap-y-7 min-[1061px]:grid-cols-4">
            {proches.map((p) => (
              <ProductCardShop key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {comparable && (
        <TableauComparatif
          lignes={lignes}
          base={sr.base}
          energie={sr.energie}
          titre={sr.base === '30g' ? 'Comparer pour 30\u00a0g' : 'Comparer dose par dose'}
          notes={(sr.notes ?? []).filter((n) => lignes.some((l) => l.href.endsWith(`/${n.handle}`))).map((n) => n.texte)}
        />
      )}

      <section
        aria-labelledby="questions"
        className="pleine-largeur grid gap-x-[clamp(24px,6vw,96px)] gap-y-4 pt-[clamp(52px,6vw,90px)] min-[761px]:grid-cols-[5fr_7fr]"
      >
        <h2 id="questions" className={TITRE_SECTION}>
          {frenchSpacing(`${sr.label} : questions fréquentes`)}
        </h2>
        <div>
          <div className="border-t border-ligne">
            {sr.faq.map(({ q, a, lien }, i) => (
              <details key={q} open={i === 0} className="volet-fiche border-b border-ligne">
                <summary>
                  <h3 className="font-sans text-[17px] font-[650] leading-snug">{frenchSpacing(q)}</h3>
                </summary>
                <div className="pb-6">
                  <p className="max-w-[66ch]">{frenchSpacing(a)}</p>
                  {lien && (
                    <Link href={lien.href} className={`inline-flex min-h-[44px] items-center ${LIEN}`}>
                      {frenchSpacing(lien.label)}
                    </Link>
                  )}
                </div>
              </details>
            ))}
          </div>
          <p className="mt-6 max-w-[66ch]">
            Tout le rayon est aussi en boutique à Coignières (78), avec du conseil gratuit{'\u00a0'}:{' '}
            <Link href="/stores" className={`${LIEN} py-3`}>
              infos et horaires
            </Link>
          </p>
          <ListeLiens titre="Nos guides pour bien choisir" liens={sr.guides.map((g) => ({ href: `/blog/${g.slug}`, label: g.label }))} />
        </div>
      </section>

      <nav aria-labelledby="autres-familles" className="pleine-largeur pt-[clamp(44px,5vw,76px)]">
        <h2 id="autres-familles" className={TITRE_SECTION}>
          Les autres protéines
        </h2>
        <ul className="mt-5 flex flex-wrap gap-2">
          {[...SOUS_RAYONS.filter((r) => r.slug !== sr.slug), { slug: 'proteines', label: 'Toutes les protéines' }].map((r) => (
            <li key={r.slug}>
              <Link href={`/categories/${r.slug}`} className="onglet inline-flex items-center">
                {r.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
