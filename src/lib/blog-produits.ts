// ============================================================
// Produits vivants dans les guides (Digital, 22/12/2026)
// ============================================================
// Au rendu (ISR 1 h), depuis Shopify :
// - bloc « comparatif » : prix, prix par dose, prix pour une quantité utile
//   (1 000 kcal, 30 g de glucides). Un format épuisé n'a pas de ligne, un
//   produit épuisé écrit « en rupture » sans prix (jamais « bientôt de retour » : rien ne dit quand) ;
// - {{moinscher:<bloc>:<dose|reference>:<handle,handle>}}phrase{{fin}} : la
//   phrase reste seulement si l'un de ces produits est le moins cher ;
// - {{enstock:<handle>}} ou {{epuise:<handle>}}phrase{{fin}} : selon son stock ;
// - {{calcul:…}}, {{si:…}}, blocs « calcul » et « cartes » : lib/calculs-guide ;
// - tableau écrit à la main : la ligne d'un produit épuisé le dit, celle d'un
//   produit retiré du site disparaît.
// Shopify illisible : pas de prix, pas de phrase qui en dépend, rien d'inventé.
//
// Pur, sauf lireEtats. Testé dans blog-produits.test.ts.
import type { ArticleBlock, BlogArticle, ProduitCompare } from './blog'
import { SANS_CALCUL, type Calculs } from './calculs-guide'
import { contenance } from './dose-fiche'
import { formatPrice } from './utils'
import { variantesVisibles } from './variantes-masquees'

/** `absent` : pas sur le site. `inconnu` : Shopify n'a pas répondu. */
export type EtatProduit = 'absent' | 'inconnu' | { formats: { grammes: number | null; prix: number }[] }
export type Etats = Readonly<Record<string, EtatProduit>>
export interface Ligne {
  handle: string
  parDose: number
  reference: number
}

const RUPTURE = 'en rupture'
const LIEN_PRODUIT = /\]\(\/products\/([a-z0-9-]+)\)/
/** Même arrondi que la fiche (lib/dose-fiche) : 27,90 € ÷ 60 = 0,47 €, pas 0,46. */
const euros = (n: number) => formatPrice({ amount: (Math.round(n * 100 + 1e-6) / 100).toFixed(2), currencyCode: 'EUR' })
const poids = (g: number) => (g >= 1000 ? `${(g / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} kg` : `${g} g`)

const enStock = (e: EtatProduit | undefined) => typeof e === 'object' && e.formats.length > 0

/** Lignes d'un produit du comparatif, une par format en stock, du plus grand au plus petit. */
function lignesDe(p: ProduitCompare, etat: EtatProduit | undefined, pour = 1) {
  if (typeof etat !== 'object') return []
  return [...etat.formats]
    .sort((a, b) => (b.grammes ?? 0) - (a.grammes ?? 0))
    .flatMap(({ grammes, prix }) => {
      const doses = 'nombre' in p.doses ? p.doses.nombre : grammes ? grammes / p.doses.grammes : null
      if (!doses) return []
      const parDose = prix / doses
      return [{ handle: p.handle, format: p.format ?? (grammes ? poids(grammes) : ''), prix, doses, parDose, reference: (parDose / (p.apport ?? 1)) * pour }]
    })
}

type Comparatif = Extract<ArticleBlock, { type: 'comparatif' }>

export function lignesComparatif(b: Comparatif, etats: Etats): Ligne[] {
  return b.produits.flatMap((p) => lignesDe(p, etats[p.handle], b.pour))
}

function tableau(b: Comparatif, etats: Etats): ArticleBlock {
  const avecPortion = b.produits.some((p) => p.portion)
  const rows = b.produits.flatMap((p): string[][] => {
    const etat = etats[p.handle]
    if (etat === 'absent') return []
    const nom = `[${p.nom}](/products/${p.handle})`
    const lignes = lignesDe(p, etat, b.pour)
    const portion = avecPortion ? [p.portion ?? ''] : []
    if (!lignes.length) return [[nom, p.format ?? '', etat === 'inconnu' ? 'prix sur la fiche' : RUPTURE, ...portion, '', '', '']]
    return lignes.map((l) => [nom, l.format, euros(l.prix), ...portion, String(Math.round(l.doses)), euros(l.parDose), euros(l.reference)])
  })
  // Sans `pour`, la dernière colonne tombe. La portion est cachée sur téléphone :
  // le nombre de portions et les prix suffisent.
  return { type: 'table', headers: b.headers, rows: b.pour ? rows : rows.map((r) => r.slice(0, -1)), serre: true, ...(avecPortion && { masqueTel: 3 }) }
}

const CONDITION = /\{\{(moinscher|enstock|epuise|si):([^}]+)\}\}([\s\S]*?)\{\{fin\}\}/g

function appliquer(texte: string, lignes: Readonly<Record<string, Ligne[]>>, etats: Etats, calculs = SANS_CALCUL): string {
  return texte
    .replace(CONDITION, (_, genre: string, args: string, phrase: string) => {
      if (genre === 'si') return calculs.textes[args] ? phrase : ''
      if (genre === 'enstock') return enStock(etats[args]) ? phrase : ''
      if (genre === 'epuise') return typeof etats[args] === 'object' && !enStock(etats[args]) ? phrase : ''
      const [bloc, colonne, handles] = args.split(':')
      const l = lignes[bloc] ?? []
      if (!l.length) return ''
      const cle = colonne === 'dose' ? 'parDose' : 'reference'
      const premier = l.reduce((m, x) => (x[cle] < m[cle] ? x : m))
      return handles.split(',').includes(premier.handle) ? phrase : ''
    })
    .replace(/\{\{calcul:([a-z]+)\}\}/g, (_, cle: string) => calculs.textes[cle] ?? '')
    .trim()
}

/** Un texte hors guide avec ses phrases {{enstock:…}} et {{epuise:…}} tranchées. */
export const texteSelonStock = (texte: string, etats: Etats) => appliquer(texte, {}, etats)

/** Article avec ses comparatifs calculés et ses phrases conditionnelles tranchées. */
export function resoudreProduits(article: BlogArticle, etats: Etats, calculs: Calculs = SANS_CALCUL): BlogArticle {
  const lignes: Record<string, Ligne[]> = {}
  for (const s of article.sections) for (const b of s.blocks) if (b.type === 'comparatif') lignes[b.id] = lignesComparatif(b, etats)
  const t = (texte: string) => appliquer(texte, lignes, etats, calculs)
  const plein = (liste: string[]) => liste.map(t).filter(Boolean)

  const bloc = (b: ArticleBlock): ArticleBlock[] => {
    switch (b.type) {
      case 'comparatif':
        return [tableau(b, etats)]
      case 'calcul': {
        const calcule = calculs.tableaux[b.id]
        return calcule ? [{ type: 'table', serre: true, ...calcule }] : []
      }
      case 'cartes':
        return calculs.handles.length ? [b] : []
      case 'table':
        return [
          {
            ...b,
            rows: b.rows.flatMap((r) => {
              const etat = etats[LIEN_PRODUIT.exec(r[0])?.[1] ?? '']
              if (etat === 'absent') return []
              return [typeof etat === 'object' && !etat.formats.length ? [`${r[0]}, ${RUPTURE}`, ...r.slice(1)] : r]
            }),
          },
        ]
      case 'list':
      case 'steps':
        return [{ ...b, items: plein(b.items) }]
      default: {
        const text = t(b.text)
        return text ? [{ ...b, text }] : []
      }
    }
  }
  return {
    ...article,
    // Section vidée (plus rien en stock) : son titre part avec elle.
    sections: article.sections.map((s) => ({ ...s, blocks: s.blocks.flatMap(bloc) })).filter((s) => s.blocks.length > 0),
    faq: article.faq.map(({ q, a }) => ({ q, a: t(a) })),
    products: article.products.filter((p) => etats[p.handle] !== 'absent'),
  }
}

/** Produits dont l'état compte : comparatifs, conditions, tableaux, « produits dont on parle ». */
export function handlesCites(article: BlogArticle): string[] {
  const out = new Set(article.products.map((p) => p.handle))
  const texte = JSON.stringify([article.sections, article.faq])
  for (const m of texte.matchAll(/\]\(\/products\/([a-z0-9-]+)\)|\{\{(?:enstock|epuise):([a-z0-9-]+)\}\}|"handle":"([a-z0-9-]+)"/g)) out.add(m[1] ?? m[2] ?? m[3])
  return [...out]
}

const OPTION_FORMAT = /^(format|poids|taille|contenance)$/i

export async function lireEtats(handles: string[]): Promise<Etats> {
  const { getProductByHandle } = await import('@/lib/shopify')
  const entrees = await Promise.all(
    handles.map(async (h): Promise<[string, EtatProduit]> => {
      try {
        const p = await getProductByHandle(h)
        if (!p) return [h, 'absent']
        const formats = new Map<number | null, number>()
        for (const v of variantesVisibles(p.variants.nodes)) {
          if (!v.availableForSale) continue
          const q = contenance(v.selectedOptions.find((o) => OPTION_FORMAT.test(o.name))?.value ?? null, null, p.title)
          const g = q?.unite === 'g' ? q.valeur : null
          formats.set(g, Math.min(parseFloat(v.price.amount), formats.get(g) ?? Infinity))
        }
        return [h, { formats: [...formats].map(([grammes, prix]) => ({ grammes, prix })) }]
      } catch {
        return [h, 'inconnu']
      }
    })
  )
  return Object.fromEntries(entrees)
}

/** Texte sans gras ni lien, pour le JSON-LD : les mêmes mots que l'écran. */
export const texteSimple = (t: string) => t.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
