// Couleur des pastilles de parfum (cartes produit, refonte 2027).
//
// - NUANCES : couleurs de la maquette validée par l'utilisateur (22/12/2026),
//   à une ou deux teintes ; elles l'emportent.
// - FAMILLES : table d'Agent Digital (22/12/2026) pour les autres parfums du
//   catalogue, une couleur par famille.
// - Parfum absent des deux : gris, jamais une couleur inventée. Le nom est de
//   toute façon écrit sous le produit et porté par la pastille (libellé
//   accessible) : la couleur n'est qu'un repère.
//
// Ajouter un parfum : une ligne dans FAMILLES. Casse et accents ignorés.
// Pur. Testé dans couleurs-parfums.test.ts.

export const COULEUR_INCONNUE = '#BDBDBD'

type Teintes = readonly [string] | readonly [string, string]

const VANILLE: Teintes = ['#F3E3B3']
const CHOCOLAT: Teintes = ['#4A2A1A']
const NEUTRE: Teintes = ['#FBFAF7']
const FRAISE: Teintes = ['#E8506A']
const PISTACHE: Teintes = ['#A9BD7A']
const COOKIE: Teintes = ['#F3EAD8', '#2B1B14']
const BROWNIE: Teintes = ['#3A2016', '#6B3F28']
const PATE_A_COOKIE: Teintes = ['#E0B97F', '#4A2A1A']

const NUANCES: Record<string, Teintes> = {
  Vanille: VANILLE,
  Vanilla: VANILLE,
  'Vanilla Creme': VANILLE,
  'Vanilla Ice Cream': VANILLE,
  Chocolat: CHOCOLAT,
  Chocolate: CHOCOLAT,
  'Chocolate Creme': CHOCOLAT,
  'Choco intense': ['#2B1610'],
  'Triple Chocolate': ['#2B1610', '#6B3F28'],
  'Chocolat au lait': ['#80553A'],
  'Chocolate Fudge': ['#3A2016'],
  'Chocolate Brownie': BROWNIE,
  'Fudge Brownie': BROWNIE,
  'Chocolate Fudge Brownie': BROWNIE,
  Chocotella: ['#5B3520', '#B98350'],
  Cookie: ['#E6CFA3', '#4A2A1A'],
  'Cookie cream': COOKIE,
  'Cookies & Cream': COOKIE,
  'Cookies and Cream': COOKIE,
  'Choco-cookie': ['#D9B27A', '#3A2016'],
  'Cookie Dough': PATE_A_COOKIE,
  'Chocolate Chip Cookie Dough': PATE_A_COOKIE,
  'Chocolat beurre de cacahuètes': ['#4A2A1A', '#D39A4A'],
  'Dark Chocolate Peanut Butter': ['#2B1610', '#D39A4A'],
  'Peanut Butter Cup': ['#80553A', '#E0AC5C'],
  'Café latte': ['#B58D68'],
  'Caramel Biscuit': ['#C98A45', '#ECD6AC'],
  'Salted Caramel': ['#C98A45'],
  'Caramel Salé Pécan': ['#C98A45', '#7A4A2A'],
  'White Chocolate': ['#F7EED9'],
  'White Chocolate Crisp': ['#F7EED9', '#DCBF8A'],
  'White Chocolate Hazelnut': ['#F7EED9', '#9A6B42'],
  Fraise: FRAISE,
  Strawberry: FRAISE,
  'Strawberry Creme': ['#F4A3B2'],
  Framboisier: ['#C2264F', '#F6E6D4'],
  Pistache: PISTACHE,
  Pistachio: PISTACHE,
  'Amande Pistache': ['#A9BD7A', '#E8D6B5'],
  'Matcha Latte': ['#8FAE5A', '#EEF0DC'],
  Neutre: NEUTRE,
  White: NEUTRE,
  'Lemon Meringue Pie': ['#F5D94B', '#FFF6D8'],
  Lemonade: ['#F7E04F'],
  'Cloudy Lemonade': ['#F7EA8C'],
  'Fruit Candy': ['#FF6FAE', '#FFC94D'],
  'Apple Burst': ['#6CC04A'],
  'Slush Puppie': ['#2F8FE0', '#E33B4E'],
  'Blue Lagoon': ['#1FB5D6'],
  'Blue Raspberry': ['#2F7FE0'],
  'Cherry Slushie': ['#C3122F'],
  'Fruit Punch': ['#E23A3A'],
  Grape: ['#6B3FA0'],
  Mango: ['#F6A21E'],
  Peach: ['#F9B48A'],
  Pineapple: ['#F4CF3A'],
  Watermelon: ['#EF5668', '#5FAE56'],
  'Blood Orange': ['#E2502A'],
  Cola: ['#5A2A1C'],
  // Pump 3G et Moonstruck II ZERO, en ligne le 28/12 (Agent Digital, 22/12/2026)
  'Fruit Burst': ['#E23A3A'],
  'Icy Blue Raz': ['#2F7FE0'],
  'Candy Coke': ['#5A2A1C'],
  'Fruit Fight': ['#E4572E'],
  'Bubble Gum': ['#F79AC0'],
  Tropical: ['#F59B2B', '#E84F7A'],
}

const FAMILLES: [couleur: string, parfums: string[]][] = [
  ['#4E2A1E', ['Triple Chocolat', 'Double Chocolate', 'Choco Brownie', 'Brownie']],
  ['#8B5A2B', ['Chocolat Noisette']],
  ['#F3E9D2', ['White Chocolate & Raspberry']],
  ['#C9A27E', ["Cookies 'N Cream", 'Chocolate Chip', 'Salted Caramel & Chocolate Chip']],
  ['#C68E3F', ['Choco-Peanuts']],
  ['#F5E6B8', ['Vanille de Madagascar']],
  ['#C27A2C', ['Cinnamon Donut', 'Apple Strudel', 'Blueberry Muffin']],
  [
    '#D6334A',
    [
      'Strawberry Cream',
      'Framboise',
      'Fruits Rouges',
      'Trois Baies',
      'Forest Berries',
      'Berry Blast',
      'Cerise-Fraise',
      'Fraise Basilic',
      'Apple Raspberry',
    ],
  ],
  ['#8E1B2F', ['Cerise', 'Cherry', 'Sour Cherry', 'Devil Cherry']],
  ['#6F4E37', ['Pêche Ice Tea']],
  ['#F39C12', ['Orange', 'Tangy Orange', 'Citron', 'Lemon', 'Pink Lemonade', 'Lime Lemon', 'Twisted Limeade', 'Citrus Berry']],
  ['#F7C531', ['Tropical Fruits', 'Tropical Sourz', 'Mad Mango', 'Ananas', 'Passion', 'Piña Colada']],
  ['#F6A87A', ['Pêche']],
  ['#7CC242', ['Pomme', 'Sour Apple', 'Millions Apple', 'Poire', 'Kiwi Poire']],
  ['#F26B7A', ['Pastèque', 'Ice Melon']],
  ['#2D8CFF', ['Rainbow Candy', 'Sour Bombs', 'Sour Candy Chews', 'Cosmic Rainbow']],
]

const cle = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

const TABLE = new Map<string, Teintes>([
  ...FAMILLES.flatMap(([couleur, noms]) => noms.map((n): [string, Teintes] => [cle(n), [couleur]])),
  ...Object.entries(NUANCES).map(([n, t]): [string, Teintes] => [cle(n), t]),
])

/** Une ou deux teintes ; gris pour un parfum absent des tables. */
export function teintesParfum(nom: string): Teintes {
  return TABLE.get(cle(nom)) ?? [COULEUR_INCONNUE]
}

/** Valeur CSS `background` de la pastille : aplat, ou deux triangles. */
export function fondParfum(nom: string): string {
  const [a, b] = teintesParfum(nom)
  return b ? `linear-gradient(135deg, ${a} 50%, ${b} 50%)` : a
}
