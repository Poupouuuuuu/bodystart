// Prix au kilo, prix à la dose et chiffres clés de la fiche produit (refonte 2027).
//
// Tout vient de la fiche Shopify : format de la variante (ou métachamp
// custom.format), tableau custom.valeurs_nutritionnelles et ses notes. Rien n'est
// estimé : une dose absente, ambiguë (« 11,5 à 15,5 g selon la saveur ») ou écrite
// différemment à deux endroits n'est pas affichée, il reste le prix au kilo.
//
// Pur, sans réseau. Testé dans dose-fiche.test.ts ; relu le 22/12/2026 sur les
// 113 fiches publiées dont les données brutes étaient disponibles.

import { formatPrice } from '@/lib/utils'

/** g et ml, ou des pièces à avaler (gélule, capsule, softgel, comprimé), ou des sachets. */
type Unite = 'g' | 'ml' | 'piece' | 'pack'

export interface Quantite {
  valeur: number
  unite: Unite
  /** Mot de la fiche au singulier, pour les pièces (« gélule »). */
  nom?: string
}

export interface Dose {
  quantite: Quantite
  /** Mot de la fiche : dose, portion, mesure, barre, canette… */
  mot: string
}

export const normTexte = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ | /g, ' ').trim()
const norm = normTexte
export const nombre = (s: string) => parseFloat(s.replace(/[  \s]/g, '').replace(',', '.'))

const NOMBRE = String.raw`(\d{1,3}(?:[  \s]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)`
const PIECES: [RegExp, string][] = [
  [/^gelules?$/, 'gélule'],
  [/^capsules?$/, 'capsule'],
  [/^softgels?$/, 'softgel'],
  [/^comprimes?$/, 'comprimé'],
]
const QUANTITE = new RegExp(`${NOMBRE}\\s*(kg|g|ml|cl|litres?|l|gelules?|capsules?|softgels?|comprimes?|packs?|sachets?)(?![a-z0-9])`, 'g')

function lire(valeur: string, unite: string): Quantite {
  const n = nombre(valeur)
  if (unite === 'kg') return { valeur: n * 1000, unite: 'g' }
  if (unite === 'g') return { valeur: n, unite: 'g' }
  if (unite === 'ml') return { valeur: n, unite: 'ml' }
  if (unite === 'cl') return { valeur: n * 10, unite: 'ml' }
  if (unite.startsWith('l')) return { valeur: n * 1000, unite: 'ml' }
  if (/^(packs?|sachets?)$/.test(unite)) return { valeur: n, unite: 'pack', nom: unite.replace(/s$/, '') }
  return { valeur: n, unite: 'piece', nom: PIECES.find(([re]) => re.test(unite))?.[1] }
}

function quantites(texte: string): Quantite[] {
  return [...norm(texte).matchAll(QUANTITE)].map((m) => lire(m[1], m[2]))
}

const memeQuantite = (a: Quantite, b: Quantite) => a.unite === b.unite && Math.abs(a.valeur - b.valeur) < 0.001

/**
 * Contenance vendue : la valeur du format de la variante, sinon le métachamp
 * format (sans ses parenthèses), sinon le titre. Plusieurs contenances
 * différentes au même endroit (« 500 g / 1 kg ») : null, on ne sait pas laquelle.
 */
export function contenance(formatVariante: string | null, formatMeta: string | null, titre: string): Quantite | null {
  for (const texte of [formatVariante, formatMeta, titre]) {
    if (!texte) continue
    // « 500 g, environ 80 doses de 6 g », « Flacon de 480 ml (48 prises de 10 ml) » :
    // la contenance est avant la virgule, la parenthèse ou le mot dose.
    const debut = texte.replace(/\([^)]*\)/g, ' ').split(/,(?!\d)/)[0]
    const lues = quantites(debut)
    if (lues.length === 0) continue
    return lues.every((q) => memeQuantite(q, lues[0])) ? lues[0] : null
  }
  return null
}

// ─── Tableau nutritionnel ───

export interface TableauNutritionnel {
  entetes: string[]
  lignes: { cellules: string[]; detail: boolean }[]
  notes: string[]
}

/** « Énergie | 1552 kJ / 370 kcal » en première ligne : une donnée, pas un en-tête. */
const estDonnee = (cellules: string[]) => cellules.length === 2 && /^(energie|proteines?|calories)\b/.test(norm(cellules[0] ?? ''))

/**
 * Lignes « a | b | c » du métachamp ; la première est l'en-tête, les lignes sans
 * « | » sont des notes. Quand l'en-tête est écrit seul au-dessus (« Pour 100 g
 * (saveur Chocolat) » puis « Énergie | … »), il devient le titre de la colonne.
 */
export function lireTableau(contenu: string | null | undefined): TableauNutritionnel | null {
  const lignes = (contenu ?? '').split('\n').map((l) => l.trim()).filter(Boolean)
  const tableau: TableauNutritionnel = { entetes: [], lignes: [], notes: [] }
  for (const ligne of lignes) {
    if (!ligne.includes('|')) {
      tableau.notes.push(ligne)
      continue
    }
    const cellules = ligne.split('|').map((c) => c.trim())
    if (tableau.entetes.length === 0) {
      const titre = tableau.notes.length === 1 && /^(pour|par)\b/i.test(tableau.notes[0])
      if (!estDonnee(cellules) || !titre) {
        tableau.entetes = cellules
        continue
      }
      tableau.entetes = ['', tableau.notes.pop()!]
    }
    tableau.lignes.push({ cellules, detail: /^dont(\s|$)/i.test(cellules[0] ?? '') })
  }
  return tableau.entetes.length ? tableau : null
}

export const POUR_100 = /pour 100 ?(g|ml)\b/
const MOTS_DOSE = 'dose|portion|mesure|prise|barre|canette|bouteille|shot|cookie'

/** Mot du premier « dose », « portion », « canette »… du texte ; « dose » sinon, ou quand il en faut 2 (« 24 g (2 mesures) »). */
const motDeDose = (texte: string) => {
  const m = new RegExp(`(\\d+)?\\s*\\b(${MOTS_DOSE})s?\\b`).exec(norm(texte))
  return m && (m[1] === undefined || m[1] === '1') ? m[2] : 'dose'
}

/** Quantité d'une dose écrite dans un titre de colonne, null si absente, ambiguë ou pour 100 g. */
export function doseDeTitre(titre: string): Dose | null {
  const t = norm(titre)
  if (!/^(pour|par)\b|^\d/.test(t) || POUR_100.test(t)) return null
  if (/\d\s*(a|-|ou)\s*\d/.test(t)) return null // « 11,5 à 15,5 g », « 1-2/jour »
  // « Par dose (1 mesure rase, 3 g) » : le poids. « Pour 1 pack (8 unités) » : le pack.
  const lues = quantites(t.replace(/(\d+) unites?/g, ''))
  const poids = lues.find((q) => q.unite === 'g' || q.unite === 'ml')
  // « Par gélule », « Par comprimé ».
  const seul = /^par (gelule|capsule|softgel|comprime)\b/.exec(t)
  const quantite = poids ?? lues[0] ?? (seul ? lire('1', seul[1]) : null)
  return quantite && { quantite, mot: motDeDose(t) }
}

/** Doses écrites dans les notes et le métachamp format. */
function dosesDeTexte(texte: string): Dose[] {
  const motif = new RegExp(
    `\\b(dose|portion|mesure|prise|barre)s?(?: recommandee)?(?: de| =| :)?\\s*${NOMBRE}\\s*(kg|g|ml|gelules?|capsules?|softgels?|comprimes?)(?![a-z0-9])(?!\\s*(?:a|-)\\s*\\d)`,
    'g'
  )
  return [...norm(texte).matchAll(motif)].map((m) => ({ quantite: lire(m[2], m[3]), mot: m[1] }))
}

/**
 * La dose de la fiche. Toutes les mentions doivent dire la même chose, sinon
 * null (ex. « 48 prises de 10 ml » et un tableau pour 15 ml).
 */
export function doseDeFiche(valeurs: string | null | undefined, formatMeta: string | null | undefined): Dose | null {
  const tableau = lireTableau(valeurs)
  const lues: Dose[] = []
  if (tableau) {
    const colonnes = tableau.entetes.slice(1).filter((e) => !POUR_100.test(norm(e)))
    const doses = colonnes.map(doseDeTitre)
    // Une colonne de dose illisible à côté (« Par 2 mesures ») : pas de réponse sûre.
    if (doses.length > 1 && doses.some((d) => !d || !memeQuantite(d.quantite, doses[0]!.quantite))) return null
    if (doses[0]) lues.push(doses[0])
  }
  for (const texte of [...(tableau?.notes ?? []), formatMeta ?? '']) lues.push(...dosesDeTexte(texte))
  if (lues.length === 0 || !lues.every((d) => memeQuantite(d.quantite, lues[0].quantite))) return null
  return lues[0]
}

// ─── Prix ───

/** Arrondi au centime le plus proche : `toFixed` seul rend 1,84 pour 36,90 / 20 = 1,845. */
export const euros = (montant: number) =>
  formatPrice({ amount: (Math.round(montant * 100 + 1e-6) / 100).toFixed(2), currencyCode: 'EUR' })
const chiffre = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(n)
const pluriel = (n: number, mot: string) => (n > 1 ? `${mot}s` : mot)
/** Pas « le dose » : masculin pour quatre mots seulement. */
const article = (mot: string) => (/^(softgel|comprimé|pack|sachet|shot|cookie)$/.test(mot) ? 'le' : 'la')

/** « 30 g », « 25 ml », « 2 gélules ». */
export function libelleQuantite(q: Quantite): string {
  if (q.unite === 'g' || q.unite === 'ml') return `${chiffre(q.valeur)}\u00a0${q.unite}`
  return `${chiffre(q.valeur)} ${pluriel(q.valeur, q.nom ?? 'unité')}`
}

/** Jusqu'à ce poids, un prix au kilo n'aide personne (compte-gouttes, roll-on). */
const MINI_PRIX_AU_KILO = 50

/** « 31,07 € le kilo », « 12,90 € le litre » ; null pour des gélules ou un tout petit format. */
export function prixAuKilo(prix: number, q: Quantite | null): string | null {
  if (!q || (q.unite !== 'g' && q.unite !== 'ml') || q.valeur <= MINI_PRIX_AU_KILO) return null
  return `${euros((prix / q.valeur) * 1000)} ${q.unite === 'g' ? 'le kilo' : 'le litre'}`
}

/** Doses entières d'un pot. Arrondi des divisions décimales : 2,01 kg de 30 g font 67 doses, pas 66. */
export const dosesEntieres = (contenu: number, dose: number) => Math.floor(contenu / dose + 1e-6)

/**
 * « 75 doses de 30 g, soit 1,20 € la dose ». Nombre de doses entières. Null si
 * la dose n'est pas écrite, si les unités ne se comparent pas (ml et g), ou si
 * le produit est une dose à lui seul (barre, canette).
 */
export function prixALaDose(prix: number, q: Quantite | null, dose: Dose | null): string | null {
  if (!q || !dose || q.unite !== dose.quantite.unite || dose.quantite.valeur <= 0) return null
  const d = dose.quantite
  const doses = dosesEntieres(q.valeur, d.valeur)
  if (doses < 2) return null
  const parDose = euros(prix / doses)
  if (d.unite !== 'g' && d.unite !== 'ml' && d.valeur === 1) {
    const nom = q.nom ?? d.nom ?? 'unité'
    return `${chiffre(doses)} ${pluriel(doses, nom)}, soit ${parDose} ${article(nom)} ${nom}`
  }
  return `${chiffre(doses)} ${pluriel(doses, dose.mot)} de ${libelleQuantite(d)}, soit ${parDose} ${article(dose.mot)} ${dose.mot}`
}

// ─── Chiffres clés ───

export interface ChiffreCle {
  /** « 23,1 g ». */
  valeur: string
  /** « de protéines par portion de 30 g ». */
  texte: string
}

export interface ChiffresCles {
  chiffres: ChiffreCle[]
  /** Parfum du tableau, quand la fiche le précise. */
  parfum: string | null
}

const MAX_CHIFFRES = 3
const PROTEINES = /^proteines?$/
const GLUCIDES = /^glucides$/

/** Actifs montrés en grand, par ordre d'intérêt : [ligne, nom, minimum en mg]. */
const ACTIFS: [RegExp, string, number][] = [
  [/^creatine( monohydrate)?$/, 'de créatine monohydrate', 1000],
  [/^(eaa\b.*|total eaa.*|acides amines essentiels.*)$/, 'd\u2019acides aminés essentiels', 1000],
  [/^(total )?bcaa\b.*$/, 'de BCAA', 1000],
  [/^l-leucine\b.*$/, 'de leucine', 1000],
  [/^malate de citrulline\b.*$/, 'de malate de citrulline', 1000],
  [/^citrulline dl-malate\b.*$/, 'de citrulline DL-malate', 1000],
  [/^l-citrulline$/, 'de L-citrulline', 1000],
  [/^l-arginine\b.*$/, 'de L-arginine', 1000],
  [/^l-glutamine\b.*$/, 'de L-glutamine', 1000],
  [/^beta-alanine$/, 'de bêta-alanine', 1000],
  [/^collagene\b.*$/, 'de collagène', 1000],
  [/^cla\b.*$/, 'de CLA', 1000],
  [/^cafeine\b.*$/, 'de caféine', 100],
  [/^l-carnitine$/, 'de L-carnitine', 1000],
  [/^(l-carnitine l?-?tartrate|l-tartrate de l-carnitine)$/, 'de tartrate de L-carnitine', 1000],
  [/^(dont )?epa\b.*$/, 'd\u2019EPA', 100],
  [/^(dont )?dha\b.*$/, 'de DHA', 100],
]

/** Vitamines et minéraux : seulement sur un tableau court, sinon lesquels choisir ? */
const MICROS: [RegExp, string, number][] = [
  [/^(dont )?magnesium elementaire$/, 'de magnésium élémentaire', 0],
  [/^vitamine c$/, 'de vitamine C', 0],
  [/^vitamine d3\b.*$/, 'de vitamine D3', 0],
  [/^vitamine k2\b.*$/, 'de vitamine K2', 0],
  [/^(dont )?zinc( elementaire)?$/, 'de zinc', 0],
]
const LIGNES_COURT = 6

/** Milligrammes et texte d'une cellule « 23,1 g » ; null pour « 79 / 77 g », « < 0,5 g » ou deux mesures. */
function poidsLisible(cellule: string): { mg: number; texte: string } | null {
  if (/·|\/|100 ?g/.test(cellule)) return null
  const m = new RegExp(`^(?:\u2248\\s*)?${NOMBRE}\\s*(g|mg|µg|μg)(?=$|\\s*[(,])`).exec(cellule.replace(/\u00a0|\u202f/g, ' ').trim())
  if (!m || nombre(m[1]) <= 0) return null
  const n = nombre(m[1])
  const mg = m[2] === 'g' ? n * 1000 : m[2] === 'mg' ? n : n / 1000
  const environ = cellule.trim().startsWith('\u2248') ? 'environ ' : ''
  if (m[2] === 'mg' && n >= 1000) return { mg, texte: `${environ}${chiffre(n / 1000)}\u00a0g` }
  return { mg, texte: `${environ}${chiffre(n)}\u00a0${m[2] === 'μg' ? 'µg' : m[2]}` }
}

function kcalLisible(cellule: string): string | null {
  // « 396,4 / 392,6 kcal » : deux parfums dans la case.
  if (/·|\d\s*\/\s*[\d,.]+\s*kcal/.test(cellule)) return null
  const lues = [...cellule.replace(/\u00a0|\u202f/g, ' ').matchAll(new RegExp(`${NOMBRE}\\s*kcal`, 'gi'))]
  return lues.length === 1 && nombre(lues[0][1]) > 0 ? `${chiffre(nombre(lues[0][1]))}\u00a0kcal` : null
}

/** « Pour 100 g (saveur Chocolat) », « Saveur de référence : Mango », « Par barre de 64 g (Salted Caramel) ». */
function parfumDuTableau(t: TableauNutritionnel): string | null {
  for (const texte of [...t.entetes, ...t.notes]) {
    const m = /saveurs?(?: de référence)?\s*:?\s+([A-ZÀ-Ü][\p{L}' -]*?)(?=[).,;:]|$)/iu.exec(texte)
    if (m && /^[A-ZÀ-Ü]/.test(m[1])) return m[1].trim()
  }
  const entete = t.entetes.map((e) => /\(([A-ZÀ-Ü][\p{L}' -]+)\)$/u.exec(e)?.[1]).find(Boolean)
  return entete ?? null
}

/** « Par portion de 30 g : 23,1 g de protéines · 132 kcal » : ce que la note donne pour une dose. */
function chiffresDeNote(t: TableauNutritionnel, dose: Dose): { nom: string; valeur: string }[] {
  for (const note of t.notes) {
    const n = norm(note)
    if (!/^(par|portion recommandee)\b/.test(n)) continue
    if (!dosesDeTexte(n).some((d) => memeQuantite(d.quantite, dose.quantite))) continue
    const proteines = [...note.matchAll(new RegExp(`${NOMBRE}\\s*g de (protéines|glucides|collagène)`, 'gi'))]
    const noms = proteines.map((m) => m[2].toLowerCase())
    if (new Set(noms).size !== noms.length) return [] // un chiffre par parfum
    const kcal = kcalLisible(note)
    const lus = proteines.map((m) => ({ nom: `de ${m[2].toLowerCase()}`, valeur: `${chiffre(nombre(m[1]))}\u00a0g` }))
    if (lus.length) return kcal ? [...lus, { nom: '', valeur: kcal }] : lus
  }
  return []
}

/**
 * Jusqu'à 3 chiffres du tableau, pour une dose si la fiche la donne, sinon pour
 * 100 g. Un tableau avec un parfum par colonne n'en donne pas (lequel choisir ?).
 */
export function chiffresCles(valeurs: string | null | undefined, dose: Dose | null): ChiffresCles | null {
  const t = lireTableau(valeurs)
  if (!t) return null
  const parfum = parfumDuTableau(t)
  const rendre = (chiffres: ChiffreCle[]) => (chiffres.length ? { chiffres: chiffres.slice(0, MAX_CHIFFRES), parfum } : null)

  const titres = t.entetes.slice(1)
  const iDose = dose ? titres.findIndex((e) => doseDeTitre(e) !== null) + 1 : 0
  const cent = titres.length === 1 && POUR_100.test(norm(titres[0])) ? 1 : 0
  const baseCent = cent && /100 ?ml/.test(norm(titres[0])) ? 'pour 100\u00a0ml' : 'pour 100\u00a0g'
  const q = dose?.quantite
  const baseDose = !dose || !q ? '' : q.unite !== 'g' && q.unite !== 'ml' && q.valeur === 1 ? `par ${q.nom ?? dose.mot}` : `par ${dose.mot} de ${libelleQuantite(q)}`

  const cellule = (motif: RegExp, colonne: number) => {
    const ligne = t.lignes.find((l) => motif.test(norm(l.cellules[0] ?? '')))
    return ligne?.cellules[colonne] ?? ''
  }
  const poids = (motif: RegExp, colonne: number) => {
    const lu = poidsLisible(cellule(motif, colonne))
    // Plus lourd que la dose elle-même : la case parle d'autre chose.
    return lu && colonne === iDose && q?.unite === 'g' && lu.mg > q.valeur * 1000 ? null : lu
  }
  const energie = (colonne: number) => kcalLisible(cellule(/^(energie|calories)\b/, colonne))

  if (iDose > 0) {
    const proteines = poids(PROTEINES, iDose)
    const glucides = poids(GLUCIDES, iDose)
    const nourrit = (proteines?.mg ?? 0) >= 10_000
    if (!nourrit) {
      const courte = t.lignes.length <= LIGNES_COURT ? MICROS : []
      const actifs = [...ACTIFS, ...courte].flatMap(([motif, nom, mini]) => {
        const lu = poids(motif, iDose)
        return lu && lu.mg >= mini ? [{ valeur: lu.texte, texte: nom }] : []
      })
      if (actifs.length) return rendre(actifs.map((c, i) => (i === 0 ? { ...c, texte: `${c.texte} ${baseDose}` } : c)))
    }
    if (!nourrit && (glucides?.mg ?? 0) < 15_000) return null
    const macros = [
      ...(proteines ? [{ valeur: proteines.texte, texte: 'de protéines' }] : []),
      ...(glucides ? [{ valeur: glucides.texte, texte: 'de glucides' }] : []),
    ]
    if (!nourrit) macros.reverse()
    const kcal = energie(iDose)
    return rendre([
      ...macros.map((c, i) => (i === 0 ? { ...c, texte: `${c.texte} ${baseDose}` } : c)),
      ...(kcal ? [{ valeur: kcal, texte: `par ${dose!.mot}` }] : []),
    ])
  }

  // Tableau pour 100 g : ce que la note donne par dose passe devant.
  const deNote = dose ? chiffresDeNote(t, dose).map((c, i) => ({ valeur: c.valeur, texte: i === 0 ? `${c.nom} ${baseDose}` : c.nom || `par ${dose.mot}` })) : []
  if (!cent) return rendre(deNote)
  const pour100: ChiffreCle[] = []
  const proteines = poids(PROTEINES, cent)
  const glucides = poids(GLUCIDES, cent)
  if (proteines && proteines.mg >= 20_000) pour100.push({ valeur: proteines.texte, texte: `de protéines ${baseCent}` })
  else if (glucides && glucides.mg >= 40_000) pour100.push({ valeur: glucides.texte, texte: `de glucides ${baseCent}` })
  const kcal = deNote.some((c) => c.valeur.endsWith('kcal')) ? null : energie(cent)
  if (kcal && (deNote.length || pour100.length)) pour100.push({ valeur: kcal, texte: baseCent })
  return rendre([...deNote, ...pour100])
}
