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
    extend: {
      colors: {
        // ─── REDESIGN V2 — Palette source de verite ─────────────
        // cf. tech-specs/redesign-v2-direction-artistique.md §A.Palette
        // Regle : vert JAMAIS en grande surface, surfaces claires dominantes.
        // Utilisation a-la-Tailwind : `bg-canvas`, `text-ink`, `bg-fresh`, etc.
        // Les valeurs vivent dans src/styles/globals.css (`--color-*`), nulle part ailleurs.

        // Surfaces (cream + blanc)
        canvas:  jeton('canvas'),  // fond principal page
        // 'card' n'est pas defini : utiliser `bg-white` (norme Tailwind)

        // Verts (CTA + titres). JAMAIS de grande surface vert.
        fresh:   jeton('fresh'),  // boutons / CTA, hover plus fonce
        'fresh-deep': jeton('fresh-deep'),  // hover des CTA fresh
        achat: jeton('achat'),  // boutons d'achat : ajouter, réserver, payer
        'achat-deep': jeton('achat-deep'),  // hover des boutons d'achat
        spruce:  jeton('spruce'),  // titres forts, accents verts
        sage:    jeton('sage'),  // pastilles benefices, surfaces vert pale

        // Textes
        ink:     jeton('ink'),  // texte courant
        'ink-mute': jeton('ink-mute'),  // texte secondaire (gris doux)

        // Accents contextuels (badges, alertes — limite a 1-2 elements/section)
        mustard:     jeton('mustard'),  // best-seller, medaille
        'mustard-ink': jeton('mustard-ink'),  // texte brun fonce sur fond mustard
        // Assombri #B85C3E → #A44F33 (a11y sprint 4) : l'ancien tombait sous le
        // seuil AA 4,5:1 en texte sur canvas / fonds terracotta/10.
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
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        // PREMIUM V2 : Fraunces (serif variable) remplace Montserrat sur les
        // ~240 usages de `font-display` du site — un seul point de changement.
        // Repli Georgia (serif) et non system-ui : si la webfont tarde, le
        // rendu reste un serif, pas un sans-serif (pas de saut de style).
        display: ['var(--font-fraunces)', 'Georgia', 'Times New Roman', 'serif'],
      },
      boxShadow: {
        // Ombres TEINTÉES vert-forêt (spruce #2D5A2D) au lieu du noir neutre :
        // une ombre noire sur un fond crème « salit » l'image, une ombre teintée
        // de la couleur d'ambiance se fond dans la page. C'est un des marqueurs
        // les plus nets entre un rendu générique et un rendu soigné.
        'soft': '0 1px 2px rgb(var(--color-ombre) / 0.04), 0 2px 8px rgb(var(--color-ombre) / 0.04)',
        'card': '0 2px 4px rgb(var(--color-ombre) / 0.04), 0 8px 24px -8px rgb(var(--color-ombre) / 0.10)',
        'lift': '0 4px 8px rgb(var(--color-ombre) / 0.05), 0 16px 40px -12px rgb(var(--color-ombre) / 0.16)',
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
      },
      borderRadius: {
        '2xl': '16px',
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
