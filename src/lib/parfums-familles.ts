// Familles de parfum du filtre « Parfum » des listes (refonte 2027, maquette
// validée par l'utilisateur le 22/12/2026) : sept familles, même couleur de
// repère que la maquette. Un parfum hors de ces familles (neutre, chocolat
// blanc, café, cola, bonbon…) n'a pas de filtre : il n'est rangé nulle part au hasard.
//
// La première règle qui reconnaît le nom l'emporte, casse et accents ignorés.
// Tout le catalogue du 22/12/2026 est vérifié dans parfums-familles.test.ts.

export interface FamilleParfum {
  /** Valeur de `?parfum=`. */
  cle: string
  label: string
  /** Une ou deux teintes (aplat, ou deux triangles). */
  teintes: readonly [string] | readonly [string, string]
}

export const FAMILLES_PARFUM: readonly FamilleParfum[] = [
  { cle: 'chocolat', label: 'Chocolat', teintes: ['#4A2A1A'] },
  { cle: 'vanille', label: 'Vanille', teintes: ['#F3E3B3'] },
  { cle: 'cookie', label: 'Cookie', teintes: ['#E0B97F', '#4A2A1A'] },
  { cle: 'fruits-rouges', label: 'Fraise et fruits rouges', teintes: ['#E8506A'] },
  { cle: 'caramel', label: 'Caramel', teintes: ['#C98A45'] },
  { cle: 'noisette-pistache', label: 'Noisette et pistache', teintes: ['#A9BD7A'] },
  { cle: 'fruits', label: 'Fruits', teintes: ['#F6A21E'] },
]

const REGLES: readonly [cle: string | null, motif: RegExp][] = [
  [null, /white choc|strudel/],
  // Bonbon ou goût « bleu », pas un fruit rouge.
  ['fruits', /blue raspberry|blue raz|apple raspberry|citrus berry/],
  ['cookie', /cookie/],
  ['caramel', /caramel/],
  ['noisette-pistache', /noisette|pista|hazelnut|chocotella/],
  ['chocolat', /choc|brownie/],
  ['vanille', /vanil/],
  ['fruits-rouges', /frais|strawb|baies|rouges|frambois|cherry|cerise|forest berries|berry blast/],
  [
    'fruits',
    /orange|ananas|pineapple|watermelon|melon|pasteque|tropical|passion|citron|lemon|lime|mang|peach|peche|grape|apple|pomme|poire|colada|fruit/,
  ],
]

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Clé de la famille d'un parfum, null si aucune ne lui convient. */
export function familleParfum(nom: string): string | null {
  const n = norm(nom)
  return REGLES.find(([, motif]) => motif.test(n))?.[0] ?? null
}

export function fondFamille({ teintes: [a, b] }: FamilleParfum): string {
  return b ? `linear-gradient(135deg, ${a} 50%, ${b} 50%)` : a
}
