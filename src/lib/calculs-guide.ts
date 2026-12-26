// ============================================================
// Ce qu'un guide dit du stock, calculé au rendu (Digital, 26/12/2026)
// ============================================================
// Un guide avec `calculs` lit ses produits dans Shopify à chaque rendu (ISR 1 h) :
// - bloc « calcul » : tableau des produits en stock (dose, nombre de doses, prix) ;
// - bloc « cartes » : ces produits, achetables sur place ;
// - {{calcul:clé}} : morceau de phrase ; {{si:clé}}phrase{{fin}} : gardée si la clé existe.
//
// Toujours : en stock seulement, sans OstroVit (Gestion, 26/12/2026) ni produit
// arrêté. Rien n'est estimé : dose illisible sur la fiche, case vide. Shopify
// illisible : ni tableau, ni carte, ni phrase.
//
// Pur, sans réseau (lecture : lib/shopify/calculs-guide). Testé dans calculs-guide.test.ts.
import { chiffresCles, contenance, doseDeFiche, dosesEntieres, euros, libelleQuantite, type Dose, type Quantite } from './dose-fiche'
import { familyOf, isAutoPromotable } from './merchandising'
import { nomCarte } from './nom-carte'
import { horsAccueil } from './vedettes'
import { listeFr } from './zone-locale'

export type SujetCalcul = 'creatine' | 'citrulline' | 'musclewhey'

export interface VarianteGuide {
  prix: number
  enStock: boolean
  options: { name: string; value: string }[]
}

export interface FicheGuide {
  handle: string
  title: string
  vendor: string
  productType: string
  tags: string[]
  description?: string
  composition?: string | null
  valeurs?: string | null
  format?: string | null
  variantes: VarianteGuide[]
}

export interface Calculs {
  textes: Readonly<Record<string, string>>
  tableaux: Readonly<Record<string, { headers: string[]; rows: string[][]; masqueTel?: number }>>
  /** Cartes du guide, dans l'ordre. */
  handles: string[]
}

export const SANS_CALCUL: Calculs = { textes: {}, tableaux: {}, handles: [] }

/** Pack vendu à partir du 02/01/2027 : sa fiche ne porte pas de dose, c'est celle du pot qu'il contient. */
export const PACK_CREATINES = { handle: 'pack-3-creatines-dedicated-3-500-g', pot: 'dedicated-nutrition-micronized-creatine-monohydrate', nombre: 3 }
export const REMPLACANTES = ['native-iso-blend', 'whey-native-protimuscle']
/** Exception de Gestion (26/12/2026) à la règle des marques jamais mises en avant (lib/merchandising), pour ce seul produit. */
const ISO_ZERO = 'iso-zero-100-whey'
/** Wheys sans caséine, dans l'ordre de Gestion (26/12/2026) ; les autres suivent, par ventes. */
const WHEYS_EN_PREMIER = [ISO_ZERO, 'element-whey-corgenic-1-kg', 'shadowhey-100-whey-protein-2-kg', 'isolate-zero-per4m-whey-isolate']
const MAX_CARTES = 6

const enStock = (f: FicheGuide) => f.variantes.some((v) => v.enStock)
const arrete = (f: FicheGuide) => f.tags.some((t) => t.trim().toLowerCase() === 'arrete')
const aMontrer = (f: FicheGuide) => enStock(f) && !arrete(f) && !horsAccueil(f)
const lien = (f: FicheGuide) => `[${nomCarte(f.title)}](/products/${f.handle})`
const NOMBRES = ['', '', 'deux', 'trois', 'quatre', 'cinq', 'six']

const OPTION_FORMAT = /^(format|poids|taille|contenance)$/i
const OPTION_PARFUM = /^(parfum|saveur|go[uû]t|flavou?r)s?$/i
const valeur = (v: VarianteGuide, nom: RegExp) => v.options.find((o) => nom.test(o.name))?.value ?? null

/** Une ligne par format en stock, au prix le plus bas de ses parfums. */
function formats(f: FicheGuide): { q: Quantite | null; prix: number }[] {
  const lus = new Map<string, { q: Quantite | null; prix: number }>()
  for (const v of f.variantes) {
    if (!v.enStock) continue
    const q = contenance(valeur(v, OPTION_FORMAT), f.format ?? null, f.title)
    const cle = q ? libelleQuantite(q) : ''
    if (v.prix < (lus.get(cle)?.prix ?? Infinity)) lus.set(cle, { q, prix: v.prix })
  }
  return [...lus.values()]
}

/** Actif d'une dose, lu dans le tableau de la fiche : « 5 g » « de créatine monohydrate par mesure de 5 g ». */
function actif(f: FicheGuide, nom: RegExp): { valeur: string; texte: string; dose: Dose } | null {
  const dose = doseDeFiche(f.valeurs, f.format)
  const c = dose && chiffresCles(f.valeurs, dose)?.chiffres.find((x) => nom.test(x.texte))
  return dose && c ? { ...c, dose } : null
}

const CREATINE = /^de créatine monohydrate/
/** « Créatine monohydrate (100 %). », « Créatine monohydrate micronisée 200 mesh (100 %) » : un seul ingrédient. */
const PURE = /^créatine monohydrate[^,;:.]*\(100\s?%\)/i

function ligneCreatine(nom: string, format: string, dose: string, doses: number | null, prix: number): string[] {
  return [nom, format, dose, doses ? String(doses) : '', euros(prix), doses ? euros(prix / doses) : '']
}

function creatine(fiches: FicheGuide[]): Calculs {
  // L'étiquette « creatine » est aussi sur d'autres produits : seul le rayon compte.
  const pots = fiches.filter((f) => aMontrer(f) && familyOf(f) === 'creatine')
  const lues = pots.map((f) => ({ f, a: actif(f, CREATINE) }))
  const rows = lues.flatMap(({ f, a }) =>
    formats(f).map(({ q, prix }) => {
      const doses = q && a && q.unite === a.dose.quantite.unite ? dosesEntieres(q.valeur, a.dose.quantite.valeur) : null
      return ligneCreatine(lien(f), q ? libelleQuantite(q) : '', a?.valeur ?? '', doses, prix)
    })
  )
  const pack = fiches.find((f) => f.handle === PACK_CREATINES.handle && enStock(f))
  const pot = fiches.find((f) => f.handle === PACK_CREATINES.pot)
  if (pack) {
    const a = pot ? actif(pot, CREATINE) : null
    const q = pot ? contenance(null, pot.format ?? null, pot.title) : null
    const doses = q && a ? PACK_CREATINES.nombre * dosesEntieres(q.valeur, a.dose.quantite.valeur) : null
    rows.push(ligneCreatine(lien(pack), q ? `${PACK_CREATINES.nombre} × ${libelleQuantite(q)}` : '', a?.valeur ?? '', doses, pack.variantes.find((v) => v.enStock)!.prix))
  }
  const textes: Record<string, string> = rows.length ? { stock: 'oui' } : {}
  const doses = new Set(lues.map(({ a }) => a?.valeur))
  if (lues.length && !doses.has(undefined)) {
    const nos = lues.length === 1 ? 'notre créatine' : `nos ${NOMBRES[lues.length] ?? lues.length} créatines`
    textes.doses =
      doses.size === 1
        ? `${lues[0].a!.valeur} par mesure pour ${nos} en stock. `
        : `${lues.map(({ f, a }) => `${a!.valeur} par mesure pour ${nomCarte(f.title)}`).join(', ')}. `
  }
  const texte = (f: FicheGuide) => `${f.handle} ${f.title} ${f.composition ?? ''} ${f.description ?? ''}`
  // Vrai des créatines en stock seulement : une aromatisée ou une Creapure de retour, et la phrase part.
  if (pots.length && pots.every((f) => PURE.test(f.composition ?? '') && /micronis|microniz/i.test(texte(f)) && !/creapure/i.test(texte(f)))) textes.pures = 'oui'
  if (pots.length && pots.every((f) => contenance(null, f.format ?? null, f.title)?.unite === 'g')) textes.poudre = 'oui'
  return {
    textes,
    tableaux: rows.length ? { stock: { headers: ['Créatine', 'Format', 'Créatine par dose', 'Doses', 'Prix', 'Prix par dose'], rows, masqueTel: 2 } } : {},
    handles: [...pots, ...(pack ? [pack] : [])].map((f) => f.handle).slice(0, MAX_CARTES),
  }
}

function citrulline(fiches: FicheGuide[]): Calculs {
  const lus = fiches.filter(aMontrer)
  const rows = lus.flatMap((f) => {
    const a = actif(f, /citrulline/)
    return formats(f).map(({ q }) => [lien(f), q ? libelleQuantite(q) : '', a ? `${a.valeur} ${a.texte}` : ''])
  })
  return {
    textes: {},
    tableaux: rows.length ? { stock: { headers: ['Produit', 'Format', 'Citrulline par dose'], rows } } : {},
    handles: lus.map((f) => f.handle).slice(0, MAX_CARTES),
  }
}

/** Protéines de lait, lait en poudre : de la caséine, même sans l'étiquette (whey PER4M, Iso Blend). */
const AVEC_CASEINE = /casé[iï]n|protéines? de lait|lait (?:écrémé|entier)|lait en poudre|poudre de lait|\bMPI\b/i
/** Autre chose que du lactosérum parmi les protéines : collagène, levure, pois, œuf. */
const AUTRE_PROTEINE = /collagène|levure|protéines? (?:de |d['’])(?:pois|riz|œuf|oeuf|soja)|ovalbumine/i

/** Whey classique sans caséine d'après sa composition ; composition absente : on ne l'affirme pas. */
export function wheySansCaseine(f: FicheGuide): boolean {
  const tags = f.tags.map((t) => t.trim().toLowerCase())
  if (!tags.includes('whey') || tags.includes('mix') || tags.includes('caseine')) return false
  // Boisson fruitée : elle ne remplace pas une whey au lait (Gestion, 26/12/2026).
  if (tags.includes('clear-whey')) return false
  return !!f.composition && /lactosérum|sérique/i.test(f.composition) && !AVEC_CASEINE.test(f.composition) && !AUTRE_PROTEINE.test(f.composition)
}

function musclewhey(fiches: FicheGuide[]): Calculs {
  const remplacantes = REMPLACANTES.flatMap((h) => fiches.filter((f) => f.handle === h && enStock(f)))
  const rang = (f: FicheGuide) => (WHEYS_EN_PREMIER.includes(f.handle) ? WHEYS_EN_PREMIER.indexOf(f.handle) : WHEYS_EN_PREMIER.length)
  const pures = fiches
    .filter((f) => aMontrer(f) && (isAutoPromotable(f) || f.handle === ISO_ZERO) && wheySansCaseine(f))
    .sort((a, b) => rang(a) - rang(b))
  const iso = fiches.find((f) => f.handle === REMPLACANTES[0])
  const saveurs = [...new Set((iso?.variantes ?? []).flatMap((v) => (v.enStock ? (valeur(v, OPTION_PARFUM) ?? []) : [])))]
  return {
    textes: { ...(saveurs.length && { saveurs: ` en ${listeFr(saveurs)},` }), ...(pures.length && { pures: 'oui' }) },
    tableaux: {},
    handles: [...remplacantes, ...pures].map((f) => f.handle).slice(0, MAX_CARTES),
  }
}

export const calculer = (sujet: SujetCalcul, fiches: FicheGuide[]): Calculs => ({ creatine, citrulline, musclewhey })[sujet](fiches)
