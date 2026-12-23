// Titres du flux Google (règle de Gestion et Digital, 23/12/2026) :
// marque + nom + type si le nom ne le dit pas + format + parfum.
// Sans répétition, sans prix ni disponibilité, 150 signes au plus, l'essentiel
// d'abord : Google compare ce titre à ce que le client tape. Pur.
import { formatPoids } from '@/lib/typo'

/** Fournisseur Shopify → marque affichée. Absent : le fournisseur tel quel. null : pas de marque devant. */
const MARQUES: Record<string, string | null> = {
  'DY Nutrition': 'DY Nutrition (Dorian Yates)',
  Dedicated: 'Dedicated Nutrition',
  'RAW Nutrition': 'Raw Nutrition',
  'BodyStart Nutrition': null, // packs et coffrets de la boutique
}
/** Marque abrégée dans le nom Shopify, à ne pas répéter. */
const ABREGES: Record<string, string[]> = { 'DY Nutrition': ['DY'], 'Optimum Nutrition': ['ON'] }

const OPTIONS_FORMAT = new Set(['poids', 'format', 'taille', 'contenance'])
/** Parfum écrit dans le nom seulement, sans option Saveur (« Muesli Protéiné - Chocolat »). */
const PARFUMS_DU_NOM = ['Neutre', 'Chocolat', 'Vanille', 'Fraise']
const VALEURS_VIDES = /^(default title|standard|à l['’]unité)$/i
/** « 2,27 kg », « 90 gélules ». Minuscules seulement : « Pump 3G » n'est pas un poids ; « 30 mg » est un dosage. */
const QUANTITE = String.raw`(?<![\d.,x])\d+(?:[.,]\d+)?\s*(?:kg|g|ml|cl|[Ll]itres?|capsules|gélules|comprimés|softgels|sachets|packs|doses)(?![\p{L}\d])`
const UNE_QUANTITE = new RegExp(QUANTITE, 'u')
const QUANTITES = new RegExp(String.raw`${QUANTITE}(?:\s*(?:et|ou|/)\s*${QUANTITE})*`, 'gu')

export interface ProduitTitre {
  title: string
  vendor: string | null
  productType: string | null
  tags: string[]
  /** Métachamp custom.format. */
  format?: { value: string } | null
}
export interface OptionVariante {
  name: string
  value: string
}

const norme = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9%+]+/g, ' ').trim()
const contient = (texte: string, mot: string) => ` ${norme(texte)} `.includes(` ${norme(mot)} `)
const propre = (s: string) => s.replace(/\s+[-\u2013\u2014]\s+/g, ' ').replace(/[\u2013\u2014]/g, ' ').replace(/[\s\u00a0\u202f]+/g, ' ').replace(/^[\s,/-]+|[\s,/-]+$/g, '')
const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const estPack = (p: Pick<ProduitTitre, 'title'>) => /^(pack|coffret)\b/i.test(p.title)

export function marqueAffichee(vendor: string | null): string | null {
  const v = vendor?.trim() ?? ''
  return v in MARQUES ? MARQUES[v] : v || null
}

/** Type en français, quand le nom ne dit pas ce que c'est. La catégorie Shopify des gainers est « Non classé » : l'étiquette fait foi. */
function type(p: ProduitTitre, nom: string): string | null {
  if (p.tags.includes('gainer')) return /gainer/i.test(nom) ? null : 'gainer'
  if (p.productType === 'Pré-workout') return /pr[eé]-?\s?workout|pwo/i.test(nom) ? null : 'pré-workout'
  if (p.productType === 'Créatine') return /cr[eé]atine/i.test(nom) ? null : 'créatine'
  if (p.productType === 'Protéines') return /prot[eé]in|whey/i.test(nom) ? null : 'protéine'
  return null
}

export function titreGoogle(p: ProduitTitre, options: OptionVariante[]): string {
  const vendor = p.vendor?.trim() ?? ''
  const pack = estPack(p)
  let marque = pack ? null : marqueAffichee(vendor)
  let nom = p.title
  if (marque) {
    if (contient(marque, vendor) && norme(nom).startsWith(`${norme(vendor)} `)) marque = null // « Mutant Mass » la dit déjà
    else for (const m of [vendor, ...(ABREGES[vendor] ?? [])]) nom = nom.replace(new RegExp(String.raw`(?<![\p{L}\d])${echapper(m)}(?![\p{L}\d])`, 'u'), ' ')
  }

  let format = ''
  const parfums: string[] = []
  for (const o of options) {
    if (VALEURS_VIDES.test(o.value.trim())) continue
    const [valeur, suite] = OPTIONS_FORMAT.has(norme(o.name)) ? o.value.split(/\s*[\u2013\u2014]\s*/) : [o.value]
    const quantite = OPTIONS_FORMAT.has(norme(o.name)) ? UNE_QUANTITE.exec(valeur)?.[0] : undefined
    if (quantite) format = quantite
    else if (!/^\d/.test(valeur) || !OPTIONS_FORMAT.has(norme(o.name))) parfums.push(valeur)
    if (suite) parfums.push(suite)
  }
  format ||= UNE_QUANTITE.exec(nom)?.[0] ?? UNE_QUANTITE.exec(p.format?.value ?? '')?.[0] ?? ''
  if (!pack) nom = nom.replace(QUANTITES, ' ')
  // « Whey Whey Concentrée », « Gélules 120 gélules » : une seule fois.
  nom = propre(nom).replace(/(?<![\p{L}\d])([\p{L}\d]+)(?: \1(?![\p{L}\d]))+/giu, '$1')
  const unite = format.replace(/^[\d.,\s]+/, '')
  if (unite && norme(nom).endsWith(` ${norme(unite)}`)) nom = nom.slice(0, nom.lastIndexOf(' '))

  // Parfum au bout du nom : il passe après le format, comme partout ailleurs.
  const parfumDuNom = pack || !format ? undefined : (parfums.length ? parfums : PARFUMS_DU_NOM).find((v) => norme(nom).endsWith(` ${norme(v)}`))
  if (parfumDuNom) {
    nom = propre(nom.split(' ').slice(0, -propre(parfumDuNom).split(' ').length).join(' '))
    if (!parfums.length) parfums.push(parfumDuNom)
  }

  const parfum = parfums.map(propre).filter((v) => v && !contient(nom, v)).join(', ')
  const titre = propre([marque, nom, ...(pack ? [] : [type(p, nom), formatPoids(format)]), parfum].filter(Boolean).join(' '))
  return titre.length <= 150 ? titre : titre.slice(0, 151).replace(/\s+\S*$/, '')
}
