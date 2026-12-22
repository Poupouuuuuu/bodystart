import type { Config } from 'tailwindcss'

// Valeurs des jetons : variables CSS de src/styles/globals.css (canaux R V B,
// pour que les opacités du type `bg-spruce/10` continuent de fonctionner).
const jeton = (nom: string) => `rgb(var(--color-${nom}) / <alpha-value>)`

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    // Style adouci (22/12/2026). Quatre arrondis, réglés dans styles/globals.css
    // (`--arrondi-*`) : pastille, bouton, carte, bloc. Les noms de Tailwind y
    // renvoient, `rounded-full` compris : un vrai rond s'écrit `rounded-rond`.
    borderRadius: {
      none: '0',
      pastille: 'var(--arrondi-pastille)',
      bouton: 'var(--arrondi-bouton)',
      carte: 'var(--arrondi-carte)',
      bloc: 'var(--arrondi-bloc)',
      sm: 'var(--arrondi-pastille)', DEFAULT: 'var(--arrondi-pastille)', md: 'var(--arrondi-pastille)', lg: 'var(--arrondi-pastille)',
      xl: 'var(--arrondi-bouton)', full: 'var(--arrondi-bouton)',
      '2xl': 'var(--arrondi-carte)', '3xl': 'var(--arrondi-bloc)',
      rond: '9999px',
    },
    extend: {
      // Titre de section (h2).
      fontSize: { section: 'clamp(27px, 3.1vw, 40px)' },
      colors: {
        // ─── REDESIGN V2 — Palette source de verite ─────────────
        // cf. tech-specs/redesign-v2-direction-artistique.md §A.Palette
        // Refonte 2027 : noir et blanc, le vert (achat) reserve a l'achat.
        // Utilisation a-la-Tailwind : `bg-canvas`, `text-ink`, `bg-fresh`, etc.
        // Les valeurs vivent dans src/styles/globals.css (`--color-*`), nulle part ailleurs.

        // Surfaces (cream + blanc)
        canvas:  jeton('canvas'),  // fond principal page
        // 'card' n'est pas defini : utiliser `bg-white` (norme Tailwind)

        // Boutons et titres : noirs. Le seul vert est celui de l'achat.
        fresh:   jeton('fresh'),  // boutons, liens
        'fresh-deep': jeton('fresh-deep'),  // leur survol
        achat: jeton('achat'),  // boutons d'achat : ajouter, réserver, payer
        'achat-deep': jeton('achat-deep'),  // hover des boutons d'achat
        spruce:  jeton('spruce'),  // titres forts
        sage:    jeton('sage'),  // fond des photos, aplats gris chaud
        ligne:   jeton('ligne'),  // filets
        contour: jeton('contour'),  // contour des champs, onglets, choix et boutons clairs

        // Textes
        ink:     jeton('ink'),  // texte courant
        'ink-mute': jeton('ink-mute'),  // texte secondaire (gris doux)

        // Accents contextuels (badges, alertes — limite a 1-2 elements/section)
        mustard:     jeton('mustard'),  // etoiles d'avis
        'mustard-ink': jeton('mustard-ink'),
        terracotta:  jeton('terracotta'),  // promo, stock bas, alerte

        // ─── V1 (DEPRECATED, conserve pour pages non-refondues) ──
        // A retirer au fur et a mesure que les pages migrent vers V2.
        brand: {
          50:  '#E8F0EA',
          100: '#D1E1D5',
          200: '#A3C3AB',
          300: '#75A581',
          400: '#478757',
          500: '#2D5A3D',
          600: '#234832',
          700: '#1A3626',
          800: '#11241A',
          900: '#09120D',
        },
        cream: {
          50:  '#FDFBF8',
          100: '#F8F4EE',
          200: '#F0EBE1',
          300: '#E2D9CE',
          400: '#C9BDB0',
        },
      },
      fontFamily: {
        // Une seule famille. `font-display` reste pour les ~240 usages du site ;
        // le dessin condensé des titres vient de h1 et h2 (styles/globals.css).
        sans: ['var(--font-archivo)', 'Helvetica Neue', 'Arial', 'sans-serif'],
        display: ['var(--font-archivo)', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        // Style à plat : une carte se détache par un filet, pas par une ombre.
        // `hero` reste une vraie ombre, pour ce qui flotte au-dessus de la page.
        'soft': 'none',
        'card': '0 0 0 1px rgb(var(--color-ligne))',
        'lift': '0 0 0 1px rgb(var(--color-ink))',
        'hero': '0 24px 70px -24px rgb(var(--color-ombre) / 0.30)',
      },
      transitionTimingFunction: {
        // Sorties « spring-like » (decel forte) : le mouvement démarre vite et
        // se pose en douceur — perçu comme physique, pas mécanique.
        'out-expo': 'cubic-bezier(0.16, 1, 0.3, 1)',
        'out-back': 'cubic-bezier(0.34, 1.4, 0.64, 1)',
      },
      spacing: {
        // L'échelle Tailwind saute de 16 (4rem) à 20 (5rem) : 9 sections V2
        // utilisent `md:py-18` qui ne générait RIEN sans ce token — le rythme
        // vertical desktop voulu par la DA (72px) s'applique enfin.
        '18': '4.5rem',
        // Écart entre deux cartes ou deux blocs voisins.
        grille: 'var(--ecart-grille)',
      },
      animation: {
        'fade-in': 'fadeIn 0.5s ease-in-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'float': 'float 6s ease-in-out infinite',
        'marquee': 'marquee 30s linear infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-15px)' },
        },
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
      },
    },
  },
  plugins: [],
}

export default config
