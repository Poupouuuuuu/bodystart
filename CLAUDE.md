# CLAUDE.md — Body Start

## Projet

Body Start est une plateforme e-commerce headless multi-univers pour une marque de compléments alimentaires sportifs avec des boutiques physiques en Ile-de-France.

- **Stack** : Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS + Shopify Storefront API + Admin API (GraphQL)
- **Phase actuelle** : Phase 1 — Nutrition + Phase 2 Click & Collect + Phase 3 Coaching & Stripe (en cours)
- **Phases futures** : Vêtements
- **Langue du site** : Français (FR)
- **Monnaie** : EUR
- **Shopify store** : bodystart-dev-store.myshopify.com

## Architecture

```
src/
├── app/                    # Next.js App Router
│   ├── layout.tsx          # Root layout (providers, fonts, metadata, CookieBanner)
│   ├── error.tsx           # Error boundary root
│   ├── (nutrition)/        # Route group Nutrition — toutes les pages boutique
│   │   ├── layout.tsx      # Header + Footer + CartDrawer + JSON-LD + revalidate=3600
│   │   ├── error.tsx       # Error boundary Nutrition
│   │   ├── page.tsx        # Homepage
│   │   ├── products/       # Catalogue et fiches produit (+ stock en temps réel ; [handle]/v/[variante] derrière ?variant=) ; page/[n] = pages 2, 3… du catalogue (SSR, 12 par page, lib/catalogue)
│   │   ├── collections/    # Collections Shopify (+ breadcrumb JSON-LD)
│   │   ├── objectifs/      # Navigation par objectif fitness
│   │   ├── blog/           # Articles
│   │   ├── account/        # Espace client (protégé par middleware + error.tsx + loading.tsx)
│   │   │   └── coaching/   # Dashboard coaching, programmes/[id], suivi de progression
│   │   ├── stores/         # Boutique physique
│   │   ├── coffrets-noel/  # Coffrets de Noël (tag coffret-noel), du 2/11 au 24/12 16 h heure de Paris, renvoi vers /packs sinon (lib/coffrets.ts)
│   │   └── ...             # Pages légales, auth, etc.
│   ├── (coaching)/         # Route group Coaching (pages publiques : home, programmes, tarifs)
│   └── api/
│       ├── contact/        # Formulaire de conseil (Resend + rate limit)
│       ├── newsletter/     # Inscription newsletter (Resend contacts)
│       ├── inventory/      # Stock en temps réel par variante/location (Admin API + rate limit)
│       ├── jeu/            # Jeu de la roue en boutique (/jeu, QR code) : register puis spin, Admin API 2026-04, limite par IP
│       │   └── erreurs/    # GET journal des 50 dernières erreurs du jeu (Upstash, sans données perso ; Bearer CRON_SECRET) ; copie lisible via le connecteur Shopify : métachamp boutique bodystart.jeu_erreurs (preview : jeu_erreurs_preview)
│       ├── caisse/         # POST page /caisse (QR au comptoir) : prénom, mobile, montant payé → vente en caisse des 30 dernières minutes créditée (lib/fidelite/caisse.ts)
│       ├── stock-alert/    # POST « me prévenir quand c'est de retour » (Supabase stock_alerts) + webhook/ inventory_levels/update → email Resend
│       │   └── sweep/      # GET cron Vercel quotidien (07:00 UTC) : rattrape les alertes que le webhook a manquées (Bearer CRON_SECRET)
│       ├── version/        # GET { sha, env } : quel commit sert la prod (skill verif-prod)
│       ├── indexnow/       # sync (POST : workflow GitHub « IndexNow » après chaque mise en prod + quotidien), webhook (Shopify products/update, HMAC), cle/[cle] (fichier /{clé}.txt)
│       └── stripe/
│           ├── checkout/   # POST — crée une Stripe Checkout Session (coaching)
│           └── webhook/    # POST — gère checkout.completed + subscription.deleted
├── components/
│   ├── layout/             # Header, PanneauRayons (menu), Footer
│   ├── home/               # Sections homepage
│   ├── product/            # ProductCardShop (carte catalogue), v2/ (BuyBoxV2, ProductGalleryV2, ReviewsV2…), StarRating
│   ├── cart/               # CartDrawer + JaugeLivraison, LignePanier, CadeauxPanier, BarrePointRelais, AjoutsPanier, CagnotteCartWidget
│   └── ui/                 # Button, SearchBar, BackToTop, CookieBanner, Reveal (apparitions au scroll), PhoneField
├── context/
│   ├── CartContext.tsx      # Panier global (+ setCartAttributes pour Click & Collect)
│   └── CustomerContext.tsx  # Auth client (Shopify Customer API)
├── hooks/
│   └── useCart.ts           # Hook wrapper pour CartContext
├── lib/
│   ├── shopify/
│   │   ├── client.ts       # GraphQL clients (Storefront + Admin API)
│   │   ├── index.ts        # Fonctions API (products, collections, cart, blog, inventory)
│   │   ├── customer.ts     # Auth (login, register, token management + cookie sync)
│   │   ├── types.ts        # Interfaces TypeScript + config boutiques physiques
│   │   ├── discounts.ts    # Création/désactivation codes promo coaching -15% (Admin API)
│   │   └── queries/        # Requêtes GraphQL (products, collections, cart, customer, blog, inventory)
│   ├── stripe/
│   │   ├── index.ts        # Client Stripe server-side
│   │   └── types.ts        # CoachingProduct, CoachingSubscription, CoachingSession + catalogue COACHING_PRODUCTS
│   ├── judgeme/index.ts     # Intégration Judge.me (avis clients)
│   └── utils.ts            # formatPrice, cn, getDiscountPercentage, etc.
├── middleware.ts            # Protection routes /account/* (cookie check)
└── styles/globals.css       # Tailwind directives + design system CSS
```

## Commandes

```bash
npm run dev       # Dev server (localhost:3000)
npm run build     # Build production
npm start         # Serveur production
npm run lint      # ESLint
```

## Git et mise en production

- Pousser sur `main` = mise en production : Vercel déploie `main` automatiquement.
- **Autorisation permanente d'Adam (25/09/2026), pour ce projet uniquement** : Claude peut faire `git push` sur `main` sans demander, à condition que ces trois commandes passent juste avant, sur l'état exact qui est poussé (arbre de travail propre) :
  - `npm run build`
  - `npm run lint -- --max-warnings=0` (même seuil que la CI)
  - `npm test`
- Si l'une échoue : on corrige ou on s'arrête, pas de push.
- **Rythme d'envoi (Gestion, 24/12/2026)** : ce jour-là, Vercel a mis le site hors ligne, limites de l'offre gratuite dépassées (197 constructions en 3 jours, 506 000 écritures de cache pour 200 000 permises). Depuis : 2 mises en ligne par jour au plus, corrections groupées ; 3 aperçus par jour au plus ; aucun envoi pour une note ou un commentaire seuls ; captures et essais en local. Le projet est dans l'équipe Vercel Pro de Nexus : ne jamais activer « Pause production deployments » dans les budgets.
- Cette autorisation ne couvre pas `git push --force` ni la réécriture d'un historique déjà poussé : pour ça, on demande toujours.

## Variables d'environnement requises

```env
# Shopify (obligatoire)
NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN=bodystart-dev-store.myshopify.com
NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN=xxx

# Shopify Admin API (requis pour Inventory/Click & Collect)
SHOPIFY_ADMIN_API_ACCESS_TOKEN=xxx

# Email (pour /api/contact + /api/newsletter)
RESEND_API_KEY=re_xxx
CONTACT_EMAIL_TO=contact@bodystart.com
RESEND_AUDIENCE_ID=xxx                    # Audience Resend pour la newsletter (optionnel)

# Site
NEXT_PUBLIC_SITE_URL=https://bodystart.com

# IndexNow (Bing, Yandex…) : 8 à 128 caractères [a-zA-Z0-9-], servie à /{clé}.txt. Production seulement.
INDEXNOW_KEY=xxx

# Cron Vercel (/api/stock-alert/sweep) — défini sur Vercel uniquement, jamais en local
CRON_SECRET=xxx                           # ≥ 32 caractères aléatoires ; Vercel l'envoie en Authorization: Bearer

# Upstash Redis (limites par IP + mémoire du jeu de la roue) : actif en prod depuis le 07/10/2026
# Noms exacts obligatoires (pas les KV_REST_API_* de l'intégration Vercel). Absentes = aucune limite.
UPSTASH_REDIS_REST_URL=https://xxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=xxx

# Stripe (coaching — paiements + abonnements)
STRIPE_SECRET_KEY=sk_test_xxx
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx

# Optionnel
JUDGEME_PUBLIC_TOKEN=xxx                     # Avis clients
JUDGEME_PRIVATE_TOKEN=xxx
```

## Tests en local

### Webhooks Stripe

Les webhooks Stripe ne sont pas automatiquement routés vers `localhost`. Il faut utiliser **Stripe CLI** pour forwarder les événements :

```bash
# Terminal 1 — serveur Next.js
npm run dev

# Terminal 2 — forwarding webhooks (garder ouvert pendant les tests)
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

> ⚠️  Le terminal `stripe listen` doit rester ouvert pendant toute la session de test.
> La CLI affiche un webhook signing secret temporaire — utiliser celui de `.env.local` si déjà configuré.

### Activation coaching manuelle

Le coaching est en **STANDBY** depuis 2026-05-23 (cf. middleware redirect 301).
La route de debug `/api/debug/activate-coaching` a été supprimée le 2026-05-25
pour fermer la surface d'attaque (trou de sécu en prod). Si le coaching est
relancé un jour, il faudra rebâtir un outil admin propre (authentifié staff).

### Cartes test Stripe

| Numéro              | Scénario            |
| ------------------- | ------------------- |
| 4242 4242 4242 4242 | Paiement réussi     |
| 4000 0000 0000 0002 | Carte refusée       |
| 4000 0000 0000 9995 | Fonds insuffisants  |
| 4000 0000 0000 3220 | 3D Secure requis    |

## Design System (refonte 2027 : noir et blanc, vert réservé à l'achat)

Source de vérité des couleurs : les variables `--color-*` de `src/styles/globals.css` (canaux R V B, lues par `tailwind.config.ts` ; `--color-ombre` = teinte de l'ombre, `--color-achat` et `--color-achat-deep` = boutons d'achat seulement). Hors Tailwind : `rgb(var(--color-spruce) / 0.1)`, jamais la valeur en dur. Seules exceptions, sans cette feuille de style : e-mails, `app/global-error.tsx`, `themeColor`. Contrôlé par `styles/jetons.test.ts`.
Maquette validée le 22/12/2026, puis **style adouci** (« Adouci partout », même jour) : couleurs moins dures, coins arrondis, titres de section en minuscules, blocs posés dans la marge. Les noms de jetons de la V2 (`fresh`, `spruce`, `sage`, `mustard`) sont gardés, leurs valeurs ont changé : ne pas se fier au nom.

- **Couleurs** : fond blanc, noir `ink` (#171614) pour textes, titres, boutons et liens (`fresh`, `spruce` et `mustard` valent aussi ce noir), gris chaud `sage` (#F4F2EE) sous les photos, filets `ligne` (#E7E4DE), contour `contour` (#CFCBC3) des champs, onglets, choix et boutons clairs, texte secondaire `ink-mute`, rouge `terracotta` (promo, stock bas, erreur). **Le vert `achat` (#1F4D14) ne sert qu'à l'achat** : « + », format au survol, ajouter, réserver, commander, pastille du panier. Texte blanc dessus ; au survol, fond blanc, texte et bord verts (`survol-achat`)
- **Typo** : Archivo seule (chasse variable), `sans` et `display`. `h1` : capitales, largeur 74, graisse 760. `h2` : minuscules, largeur 84, graisse 700 (taille `text-section` ; même dessin hors titre : `.titre-section`). `h3` : graisse 650. Tout vient de la feuille de style : ne pas remettre `font-extrabold`, `tracking` ni `leading` sur un titre. `Repli page` et `Repli section` (Arial resserré, largeur mesurée) évitent le saut à l'arrivée de la police
- **Forme** : quatre arrondis réglés dans `globals.css` (`--arrondi-*`), auxquels renvoient les `rounded-*` de Tailwind : `rounded-pastille` 7 px (badges, parfums), `rounded-bouton` 12 px (boutons, champs, choix ; `rounded-full` aussi), `rounded-carte` 18 px (14 sur téléphone), `rounded-bloc` 26 px (20 sur téléphone). Un vrai rond s'écrit `rounded-rond`. Écart entre cartes : `gap-grille` (14 px, 10 sur téléphone). Traits de 1 px. Un bloc de couleur se pose dans la marge avec `.bloc` et `.bloc-dedans`, jamais d'un bord à l'autre (seule l'image du haut de l'accueil prend toute la largeur). À plat : `shadow-card` est un filet gris, `shadow-lift` un filet noir, seul `shadow-hero` est une ombre (ce qui flotte)
- **Boutons** : `.btn-primary` (noir) / `.btn-secondary` / `.btn-ghost` + `.press`
- **En-tête** : mot BODYSTART en texte noir ; le logo vert reste au pied de page, dans le favicon et les documents
- **Menu** (`lib/menu.ts`, `layout/PanneauRayons`) : bouton « Rayons » et panneau pleine largeur, toujours dans le HTML (`hidden`). Se ferme au clic dehors (`pointerdown` : sur iPhone un clic dans le vide n'atteint pas `document`), avec Échap (focus rendu au bouton) et au changement de page. Le pied de page lit la même liste. « Carte cadeau » n'apparaît que si le produit est publié (`lib/shopify/carte-publiee`, cache 15 min)
- **Rayons** (`lib/categories.ts`) : `autresTypes` ajoute des types de produit Shopify à un rayon (Barres et boissons : Snacks, Boissons ; Santé : Boosters). `/categories/boosters` redirige vers `/categories/sante`. Un nouveau type de produit Shopify doit entrer dans un rayon, sinon ses fiches ne sont que dans « Tous les produits »
- **Carte produit** (`ProductCardShop`, calculs dans `lib/choix-carte.ts` côté serveur) : photo = plus grand format en stock du parfum affiché, tous les formats en stock avec leur prix (pas de « dès »), parfums en carrés de couleur (`lib/couleurs-parfums.ts` : nom toujours lisible, gris si le parfum n'est pas dans la table, jamais de couleur inventée). « + » ouvre les formats dans la carte ; un format absent dans ce parfum mais en stock dans un autre dit « Dispo en … » (1er clic : change de parfum, 2e : ajoute) ; « Photo du format … » ou « Photo d'un autre parfum » quand la variante n'a pas la sienne (Shopify renvoie alors l'image principale du produit). La fiche s'ouvre sur le même parfum, dans son plus petit format en stock (`pickOpeningVariant`, 24/12/2026)
- **Mouvement** : `<Reveal>` pour les sections sous la ligne de flottaison, **jamais sur le h1 du hero ni l'image `priority`** (LCP)
- **Dépréciés** : `brand-*`, `cream-*`, `gray-*` — ne subsistent que sur les pages coaching (standby, hors périmètre V2)
- **Mobile first (2026-09-05)** : la majorité du trafic est mobile. Règles : zones tactiles **44 px** minimum (`h-11`, `min-h-[44px]`) sur nav, CTA, pastilles, chips, liens de pied de page ; champs de saisie et `select` en **16 px** sous `md` (sinon iOS zoome au focus) ; sur la fiche produit la barre « Ajouter au panier » (avec le prix et la variante choisie) suit la visibilité du CTA principal via IntersectionObserver ; fiche produit refaite en 2027 (voir « Fiche produit » dans Points d'attention) ; éléments fixés en bas avec `pb-[max(0.75rem,env(safe-area-inset-bottom))]` (`viewportFit: 'cover'`). Vérifier avec l'audit Playwright 390×844 avant de livrer.

## Contrôle avant fusion (22/12/2026)

Construire aussi en mode production : `VERCEL_ENV=production npm run build`. Hors production, les fiches lisent le cookie d'aperçu de saison et ne sont pas construites à l'avance : une fiche qui plante passe en aperçu et arrête la mise en ligne (Black Burn, produit publié sans sa variante ; ce cas est géré par `aDesVariantes`, `lib/variantes-masquees`).

## Performance mobile (règles, 2026-09-05, revues le 08/10/2026)

Mesure de référence : `node .claude/skills/verif-prod/scripts/probe-perf.mjs [--url …] [--runs 5] [route…]` (Playwright, 390×844 ×3, 4G lent + CPU ×4, médiane de 5 chargements, élément LCP et Ko par type ; `CHROMIUM_PATH=/opt/pw-browsers/chromium` en session cloud). Lighthouse en mode simulé varie de ±10 points d'un run à l'autre, ne jamais conclure sur un seul run. Comparer prod et preview dans la même session.
- **Le goulot est la bande passante** : en 4G lente, chaque Ko téléchargé avant l'affichage coûte ~5 ms de LCP. Relevé du 08/10/2026 avant corrections : accueil 3,2 à 3,6 s, `/products` 4,7 s, fiche produit 1,4 s, catégorie 1,0 s.
- **LCP** : tout grand visuel au-dessus du pli est un `<Image priority>` (jamais un `background-image` CSS : découvert tard, non préchargé) **avec `fetchPriority="high"`** : en Next 15, `priority` précharge en priorité réseau basse.
- **Accueil 2027 (22/12/2026)** : `components/home/accueil2027/` (maquette validée par l'utilisateur) : grandes images qui défilent (`Heros`, deux cadrages en `<picture>`, la première préchargée par largeur, élément LCP), « Les plus vendus » (`getPlusVendus` : classement des ventes de Shopify, comme `/products`, sans OstroVit, packs ni accessoires ; pas la liste des vedettes), onglets par famille chargés au premier clic (`/api/accueil-rayons`, `lib/accueil-rayons`), rayons en photo, conseil, carte cadeau si elle est publiée, boutique, guides. Pendant une période de saison décorée, `components/home/AccueilSaison.tsx` (l'accueil d'avant, inchangé) prend la place : les deux points suivants ne concernent plus que lui. Boutons `.bouton*`, `.onglet`, `.piste` dans globals.css.
- **Haut de l'accueil (refonte 2027)** : cinq images qui défilent (six au plus), modèle validé par l'utilisateur le 22/12/2026. Images, titres, textes, boutons, stock et dates facultatives (heure de Paris) dans `src/content/heros-accueil.ts`, seul fichier à modifier. Une image dont le produit est épuisé se cache seule (`stock`, lu dans `catalogueDuSite`), la suivante prend la première place et le H1 ; « Viens nous voir » reste toujours. Deux cadrages par image (`heros-…-large.webp` 3840 × 1200, produit centré à 62 % de la largeur, entre 7 % et 68 % de la hauteur ; `heros-…-tel.webp` 810 × 1080), un nom de fichier nouveau à chaque photo, puis `node scripts/images-tailles.mjs`. `HerosCarrousel` : tout le texte est dans le HTML, la première image seule est préchargée et reste affichée sans JS, les autres sont demandées une par une après `load`. 6,5 s par image, arrêt au survol, au focus clavier, onglet caché, pause, et d'emblée si le visiteur demande moins d'animations. Le H1 garde mot pour mot « Compléments alimentaires et nutrition sportive à Coignières ». Élément LCP : la photo, préchargée en priorité haute selon la largeur. Pastille « Offerte dès … » des cartes : calculée depuis les paliers (`offresDesCartes`), retirée dans le navigateur à la fin de la période.
- **Ancien hero de l'accueil (jusqu'au 28/11/2026)** : `sizes` à 70vw sous 640 px, le téléphone prend la variante 828 px (67 Ko au lieu de 128 Ko) ; sur mobile seul le haut de la photo se voit, sous un voile sombre. Photo : `/assets/interieur.webp` (cadrage `object-[50%_38%]`), 45 Ko servis à 390 px ×2 et 125 Ko à 1440 px ; remise le 14/10/2026 après un essai d'une journée avec le présentoir Nutrimuscle, non retenu. Photos de la boutique dans `public/boutique/` : nouveau nom de fichier à chaque nouvelle photo (pas d'ancienne version servie depuis un cache). Galerie de l'accueil : carrousel de cartes verticales 3:4 (les photos sont en portrait, jamais de bandes larges) ; `CarrouselBoutique` = défilement CSS natif rendu côté serveur, flèches ajoutées en JS, pas de défilement automatique.
- **Fond végétal** : retiré avec la refonte 2027 (fond gris uni `sage`, aucun fichier à charger).
- **`<Suspense>` et `loading.tsx` cachent le contenu sans JS** (constaté le 08/10/2026) : le HTML d'une frontière part dans un `<div hidden>` révélé par un script quand elle n'est pas prête au premier envoi, **et aussi, même prête, dès que son contenu dépasse ~12 Ko** (`progressiveChunkSize` de React, non réglable dans Next). Header, Footer, meilleures ventes, /stores, /packs et la zone d'achat de la fiche étaient ainsi invisibles sans JS. Règle : pas de `<Suspense>` autour d'un contenu visible, pas de `loading.tsx` sur une page ISR ; le placer dans un composant client n'y change rien (essayé). Contrôle : `curl -s URL | grep -c '<div hidden id="S:'` doit renvoyer 0.
- **`useSearchParams`** : jamais sans contenu d'attente rendu côté serveur. Un `<Suspense>` vide fait basculer tout son contenu en rendu navigateur (rien avant le JS, pas de liens dans le HTML). Modèle : `components/liste/ListeProduits`, où seul un petit composant qui rend `null` (`LecteurAdresse`) appelle `useSearchParams` dans un `<Suspense fallback={null}>` ; la grille est rendue à côté, sans filtre, puis filtrée après lecture de l'adresse.
- **Police** : Archivo seule depuis la refonte 2027 (Fraunces et Inter retirées).
- **Images (28/11/2026)** : l'optimiseur Vercel `/_next/image` est interdit (quota épuisé le 25/11, 402). Tout passe par `@/components/ui/Image` (ESLint interdit `next/image` ailleurs) : images Shopify redimensionnées par le CDN Shopify (`?width=`), photos locales du manifeste `lib/images-locales.ts` servies en variantes WebP fixes de `public/tailles/` (384 à 1080 px), le reste tel quel. Taille 480 ajoutée dans `next.config.js` (une carte fait 444 px sur un téléphone ×3). **Toute nouvelle photo locale** : relancer `node scripts/images-tailles.mjs` et commiter `public/tailles/` avec le manifeste, sinon elle part en pleine taille.
- **Bandeau cookies (28/11/2026)** : compact (117 px sur mobile), « Tout refuser » et « Tout accepter » identiques ; il publie sa hauteur dans `--bandeau-cookies` sur `<html>`, et tout élément fixé en bas s'y place avec `bottom-[var(--bandeau-cookies,0px)]`.
- **Erreur React 418, corrigée le 22/12/2026** : environ 1 chargement sur 8 en prod depuis novembre, 11 sur 30 avec la refonte. Défaut de React 19.2 (`replayBeginWork`) : un élément HTML dont l'enfant direct attend un morceau de page pas encore reçu est rejoué sans remettre le curseur d'hydratation en place ; React attend `<main>`, trouve son 1er enfant et refait toute la page (éléments du layout en double sous `<body>`, HTML servi juste). Next découpe la page dès 3 200 caractères : plus elle est riche, plus ça arrive. Règle : dans un layout, `<main>` passe par `components/layout/ZonePrincipale` (composant client, enfant direct toujours présent), jamais `<main>{children}</main>` dans un composant serveur. Mesure : 10 onglets ouverts ensemble dans le même navigateur, compter les `pageerror` #418.
- **Écritures de pages, page identique (28/12/2026)** : Vercel ne facture pas une page refaite à l'identique. Les lectures serveur sont donc livrées dans l'ordre des demandes (`lib/ordre-rendu`), sinon Next numérote autrement les morceaux de la page et tout est réécrit pour rien (82 à 93 % des régénérations avant, 0 après sur 170 pages). **Toute nouvelle lecture faite pendant le rendu** passe par `shopifyFetch`, `shopifyAdminFetch`, `cacheOrdonne` (à la place de `unstable_cache`) ou `enOrdre`. Jamais d'heure exacte, de hasard ni d'identifiant généré dans le HTML d'une page en cache.
- **JS initial** : pas de `graphql-request` (client Shopify = `fetch`, `lib/shopify/client.ts`) ; `libphonenumber-js` importé dynamiquement au point d'usage ; toasts via `@/lib/toast` (jamais `react-hot-toast` en import direct, sinon le `<ToasterLazy>` ne se monte pas) ; tiroir panier monté à la demande (`CartDrawerLazy`).
- Le plancher actuel (~3 s de tâche JS au CPU ×4) vient du runtime App Router + React + hydratation : ne s'attaque qu'en réduisant les composants client de la fiche (BuyBoxV2), pas en optimisant des libs.

## Outillage Claude Code (25/09/2026)

Tout est dans `.claude/` (hooks, skills, agents) et documenté dans `.claude/hooks/README.md`.

| Type | Nom | Usage |
| --- | --- | --- |
| Hook | `protect-files.js` (PreToolUse) | refuse l'écriture sur `.env*`, `backups/`, migrations commitées |
| Hook | `no-dash.js` (PostToolUse) | signale « — » / « – » introduits dans du texte client ; `--scan src` pour auditer |
| Hook | `mark-dirty.js` + `stop-check.js` (Stop) | tsc + vitest related si du code a changé dans le tour |
| Skill | `bodystart-voix` (Claude seul) | registre, lexique interdit, zéro tiret long, équité catalogue, allégations |
| Skill | `bodystart-seo-geo` (Claude seul) | SEO / GEO : structure des pages, titles, JSON-LD, local |
| Skill | `/verif-prod [handle]` | après un push : attend le commit sur Vercel, sonde mobile 390×844, captures `qa-shots/` |
| Skill | `/fiche-produit <handle…>` | export, données officielles, écriture contrôlée (sauvegarde + vérification), images |
| Agent | `relecture-fiche` | conformité UE 1924/2006 + voix, verdict Publiable / À corriger |
| Agent | `marque-scraper` | données officielles de marque telles quelles → `changes.json`, pose `texte_reecrit = false` |

- Hooks actifs depuis le 25/09/2026 via `.claude/settings.json` (forme exec : `command: node` + `args`, rechargés à chaud). Pour les couper le temps d'une session : `disableAllHooks: true` dans les réglages.
- Metafield produit `custom.texte_reecrit` (booléen, épinglé, filtrable dans l'admin) : `false` = texte de marque repris tel quel, à personnaliser en priorité ; passer à `true` après réécriture. Initialisé à `false` sur tout le catalogue le 25/09/2026.
- Écritures Shopify par script : app dédiée « BodyStart Scripts » (jeton `SHOPIFY_SCRIPTS_ADMIN_TOKEN`, local uniquement), marche à suivre dans `tech-specs/shopify-app-scripts.md`. Sans ce jeton, `shopify_apply.py --emit` produit les mutations pour le connecteur Shopify MCP. Jamais de `write_products` sur l'app du site.

## Conventions de code

- Composants en PascalCase, fichiers en PascalCase pour les composants
- Pages et layouts en `page.tsx` / `layout.tsx` (convention Next.js)
- Queries GraphQL dans `src/lib/shopify/queries/` séparées par domaine
- Utiliser `cn()` (clsx + tailwind-merge) pour les classes conditionnelles
- Le thème Coaching/Nutrition est détecté via `pathname.startsWith('/coaching')` ou `searchParams.theme === 'coaching'`
- Les prix sont toujours formatés via `formatPrice()` qui utilise le locale `fr-FR`
- `'use client'` uniquement quand nécessaire (hooks, state, event handlers)
- Admin API utilisée uniquement côté serveur (Server Components, API routes)

## Boutiques physiques

- **Boutique 1** : Body Start Nutrition — 8 Rue du Pont des Landes, 78310 Coignières — 07 61 84 75 80 — du lundi au samedi, 11h-19h sans coupure, fermé le dimanche
  - Location ID Shopify : `gid://shopify/Location/119350657366` (« BodyStart Coignières », celui de `BODY_START_STORES` ; l'ancien 114075795838 n'est plus utilisé)
  - Status : Active (`isActive: true`)
- **Pas de 2ᵉ boutique** (confirmé le 08/10/2026) : aucune mention sur le site.
- Config dans `src/lib/shopify/types.ts` → `BODY_START_STORES`

## Intégrations externes

- **Shopify Storefront API 2026-10** : Produits, collections, panier, checkout, clients
- **Shopify Admin API 2026-10** : Inventory levels par location (Click & Collect), codes promo (parrainage, cagnotte, coaching), newsletter, flux Google
  - Version unique `SHOPIFY_API_VERSION` dans `lib/shopify/client.ts` (épinglée le 08/10/2026 ; avant, 2024-04 n'était plus supportée et Shopify servait 2025-10 à la place). Le jeu de la roue et les politiques épinglent 2026-04. À remonter avant octobre 2027 : valider chaque requête contre le nouveau schéma (introspection Storefront, `validate_graphql_codeblocks` pour l'Admin), y compris les champs passés en variables (ex. `customerSelection` remplacé par `context` dans les codes promo).
  - Restes dépréciés mais servis en 2026-10 : `Cart.discountAllocations` (panier), `Product.featuredImage`/`images` (flux Google), `Customer.emailMarketingConsent` (newsletter), `codeDiscountNodes` (coaching).
- **Stripe** : Paiements coaching (Checkout Sessions, subscriptions, webhooks)
- **Judge.me** : Avis clients (via API REST)
- **Resend** : Emails transactionnels (contact, newsletter)
- **Upstash Redis** : limites de requêtes par IP sur les routes publiques + mémoire du jeu de la roue (voir Points d'attention)

## Points d'attention

- Les routes `/account/*` sont protégées par `src/middleware.ts` — vérifie la présence du cookie `body-start-customer-token`
- Click & Collect fonctionnel : stock réel via Admin API, case « Je viens le chercher à Coignières » en bas du tiroir (`lib/retrait`), attributs panier transmis au checkout
- **Produits composés** (packs, coffrets : `requiresComponents`) : le prix est celui de la variante parente (pas la somme des composants), la disponibilité vient des composants. Stock affiché sur la fiche = `sellableOnlineQuantity` du parent, calculé par Shopify sur le composant le moins disponible des emplacements de vente en ligne (Coignières seule ; `lib/shopify/stock-boutique.ts`). Les remises Shopify s'appliquent aussi aux lignes composants : un cadeau de la barre (Crunch Bar, créatine 500 g) présent dans un coffret est à vérifier au checkout.
- **Mode saison (refonte 2027)** : plus aucun décor (décision de l'utilisateur, 22/12/2026). Une période du métachamp boutique `bodystart.saison` (lu par `lib/shopify/saison.ts`, cache 15 min) ne change que le texte et le lien du bandeau d'annonce, toujours noir ; il bascule à l'heure pile dans le Header, et les annonces de `lib/fermetures` passent devant. L'ancien accueil ne doit jamais revenir. Le code des décors (`components/saison`, `components/home/AccueilSaison`, `components/home/accueil`, CSS de `lib/saison`, `lib/selection-saison`) est gardé éteint : rien ne le monte, ne pas le rebrancher. La fiche du cadeau d'un palier de la période (`bodystart.paliers_cadeaux`) le dit toujours sous le prix (`cadeauDeFiche`, `lib/paliers`). Hors production : `?saison=black-week|noel|halloween|aucun` et `?saison_date=AAAA-MM-JJ` pour essayer le bandeau.
- **Vedettes de l'accueil** (19/10/2026) : metafield boutique `bodystart.accueil_vedettes` (json, `handles` dans l'ordre), lu par `lib/shopify/vedettes.ts` (cache 15 min). Bloc « Ce qui part vite » (le 1er produit prend la grande tuile) et sélection de saison : ces produits, publiés sur le site et en stock ; complément si besoin par le chiffre d'affaires 60 jours (ShopifyQL, cache 6 h ; meilleures ventes Shopify si indisponible), hors boissons, barres, snacks, accessoires, packs et produits à moins de 20 € (`lib/vedettes.ts`). La liste du metafield fait foi, marques exclues des blocs automatiques comprises.
- **Listes de produits (refonte 2027)** : `/products` et `/categories/[slug]` partagent `components/liste/ListeProduits` (onglets de rayon et de famille avec leur nombre, tri, parfum, grille) ; filtres, tri et adresse dans `lib/liste-produits` (`?cat= &tag= &parfum= &tri=`, `?obj=` gardé pour les anciens liens, `?cat=snacks` et `?cat=boissons` renvoyés vers « Barres et boissons »). Ses rayons (`RAYONS_LISTE`) doivent suivre `lib/categories`, contrôlé par un test. Parfums : sept familles dans `lib/parfums-familles` ; un parfum sans famille sûre (neutre, chocolat blanc, café…) n'en a pas ; un nouveau parfum au catalogue est à ajouter au relevé du test. Filtrer par parfum ne garde que ce qui est en stock dans ce parfum et ouvre la carte dessus (`varianteId`). Tri : `/products` s'ouvre sur « Recommandés » (`ordreRecommande`, `lib/catalogue`, aussi pour `/products/page/N`) : ordre des ventes, avec dans les 12 premiers une barre et une boisson au plus, en 11e et 12e, ni accessoire ni carte cadeau. « Les plus vendus » (2e choix, et tri par défaut des rayons) = classement des ventes de Shopify sans retouche, caisse comprise (`BEST_SELLING`) : ne jamais donner ce nom à un ordre arrangé. Épuisés toujours en fin. Page d'un rayon : tous les produits dans le HTML, texte complet, guides et questions sous la grille ; les deux tuiles du rayon protéines sont dans `Tuiles.tsx`.
- **Panier (refonte 2027)** : tiroir de 430 px, plein écran sur mobile. De haut en bas : barre à deux paliers (`JaugeLivraison`), articles et cadeaux (photo de la variante), « Ajoute une barre » si elle suffit, « Tu peux ajouter » (2 articles au plus, `lib/panier-affichage` : jamais un produit ou une famille déjà au panier, ni un cadeau atteint, ni OstroVit, retiré dans `/api/cross-sell`), cagnotte, puis la case du retrait, le prix de la livraison, le total (produits seuls) et « Commander ». Classes `.tiroir*` (globals.css) : ordinateur et tablette (720 px de haut et plus), seuls les articles défilent ; téléphone ou écran bas, tout défile, retrait, total et bouton collés en bas (un pied fixe complet prenait 37 % de l'écran, reproche déjà fait par Adam). Une fenêtre ouverte depuis le tiroir passe par `createPortal` : il est transformé, un élément `fixed` y serait mal placé. Retrait : le jour prend sa date quand une fermeture exceptionnelle précède (« lundi 28/12 à 11 h », `statutOuverture`).
- **Fiche produit (refonte 2027)** : `BuyBoxV2` (photo à gauche, achat à droite collant au défilement ; une colonne jusqu'à 900 px, barre d'achat fixe seulement là). Parfums et formats : `ChoixVariante`, même logique et même variante d'ouverture que la carte (`lib/choix-carte`), repli `ChoixOptions` pour les options qu'elle ne lit pas. Prix au kilo et à la dose par variante, chiffres clés : `lib/dose-fiche`, lus dans la fiche Shopify, jamais estimés ; un doute (deux doses différentes, fourchette, un chiffre par parfum) = rien, il reste le prix au kilo ; pas pour les accessoires, packs, coffrets, vêtements ni la carte cadeau. Mode d'emploi : `lib/sections-description` déplace le paragraphe « Comment l'utiliser » de la description dans son volet, sans le réécrire. Stock : « En stock » si Shopify le dit, jamais de quantité ni de compte à rebours (décision du 22/12/2026). `ProductDescriptionV2`, `NutritionTableV2`, `CompositionV2` et `QuestionProduitV2` ne sont plus montés. « À prendre avec » (`pickComplements`) : un produit par famille ; à moins de 4, un shaker puis une barre s'ils manquent ; à 3, grille de 3 (piste à faire glisser sur téléphone).
- **Cartes produit (refonte 2027)** : `ProductCardShop` partout. Nom = ce qui précède « - » dans le titre Shopify (`lib/nom-carte`) ; titre complet dans le H1 de la fiche, le `alt` et l'`aria-label`. Ligne grise : marque, parfum, format s'il n'y en a qu'un. Pastilles sur la photo, en noir et blanc, deux au plus : offre, remise, « Plus que X », « Nouveau » (« Best-seller » et « Santé » retirées).
- **Cartes de pack** (19/10/2026) : image principale du pack (PNG détouré, proportions réelles) sur le fond gris des photos ; même règle en tête de la galerie de la fiche pack (`BundleGalleryV2`, vignettes « Dans ce pack » inchangées) ; la pile des pots composants n'est plus qu'un repli sans image (`BundleComposite`).
- **Coffrets de Noël** (15/10/2026) : tag `coffret-noel`, page `/coffrets-noel`, bloc de l'accueil et lien « Coffrets de Noël » des fiches du 2/11 au 24/12 16 h (heure de Paris, chaque année) ; ensuite la page renvoie vers `/packs` (renvoi temporaire). `/packs` ne montre que la collection Shopify `packs` : y ajouter un coffret pour l'y vendre. Hors production, `?coffrets_date=2026-11-10` force la date (page alors dynamique ; en production `searchParams` n'est pas lu, l'accueil reste en ISR). Statut UNLISTED inutilisable pour eux : il retire aussi le produit de la caisse (POS).
- **Retours de sept visites d'essai (24/12/2026)** :
  - Fiche : s'ouvre sur le plus petit format en stock du parfum montré (`varianteOuverte`, `lib/choix-carte`), le prix « dès » des listes. La photo des listes reste celle du plus grand format (`varianteMontree`, règle de l'utilisateur du 22/12). Un lien `?variant=` est toujours respecté.
  - Dates : `lib/arrivee.ts`, toujours « estimée ». Départ le jour même avant midi, sinon à la prochaine ouverture (fermetures comprises), puis jours ouvrés de `lib/shipping`. Calculées dans le navigateur (`useMaintenant`) : les pages sont en cache.
  - Recherche sans résultat : `rechercherProches` retire un mot, `lib/recherche-pages` propose les pages du site (cagnotte, livraison, boutique…). Une faute d'une lettre est corrigée seulement si rien n'est trouvé, jamais sur un mot du catalogue (`rechercherCorrige`), et la page le dit (« Résultats pour « collagène » »).
  - Plus de fenêtre « -5 % » ni d'étiquette `popup-10` (elle envoyait le code BIENVENUE5). L'inscription aux e-mails est dans le pied de page, sans code.
  - Lien « Aller au contenu » : garder le `<div>` autour. Next donne le focus au premier élément du layout à chaque changement de page.
  - Tableau `custom.valeurs_nutritionnelles` : une seule colonne de dose (« Pour 100 g » en plus est permis), sinon la fiche perd ses doses et le produit sort du comparatif.
- La newsletter est connectée à `/api/newsletter` (Resend contacts + email de bienvenue avec code promo)
- L'API `/api/contact` échappe le HTML des champs saisis (en plus de la limite par IP ci-dessous)
- **Upstash Redis, état réel** :
  - Actif en prod depuis le 07/10/2026 (variables ajoutées sur Vercel puis redéploiement). Vérifié le jour même : `/api/subscribe` refuse (429) dès la 6ᵉ requête, `/api/jeu` dès la 11ᵉ. Avant cette date, constaté absent en prod (aucune limite ne s'appliquait), depuis quand : inconnu. Preview : vérifiée le 07/10/2026, mêmes résultats.
  - Le code ne lit que `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`. Si elles manquent (ou contiennent `xxx`), chaque route passe **sans limite et sans erreur** : après tout changement de variables, refaire le test ci-dessous.
  - Limites par IP (fenêtre glissante) : `/api/contact`, `/api/subscribe`, `/api/stock-alert`, `/api/loyalty/me/enroll`, `/api/loyalty/customers/upsert` : 5 / 10 min ; `/api/jeu` : 10 / 10 min par étape (register, spin) ; `/api/loyalty/me/redeem-online`, `/api/loyalty/me/ambassador/redeem` : 10 / 1 min ; `/api/inventory`, `/api/loyalty/preview` : 30 / 1 min ; `/api/caisse` : 10 / 10 min par IP, puis par numéro (empreinte) 5 essais par jour, 1 achat ajouté par jour et 3 par 30 jours.
  - Envoi d'un numéro (`/api/loyalty/me/enroll`, `/api/loyalty/me/phone`) : en plus, 5 / 10 min par compte et 10 / jour par compte et par IP (`lib/loyalty/limite-numero`). L'activation en ligne ne fait que créer une fiche (`createLoyaltyCustomer`) : un numéro déjà connu se rattache en boutique (décision de Gestion du 22/12/2026).
  - Jeu de la roue (`src/lib/jeu-roue/store.ts`) : résultat gardé ~13 mois par e-mail et par téléphone (2ᵉ tentative réaffichée tout de suite, même téléphone reconnu avec un autre e-mail). Le verrou anti double code ne dépend pas de Redis (réservation atomique dans le métachamp Shopify du client). Supprimer une fiche et un code de test dans Shopify n'efface pas cette mémoire : tester avec des e-mails et numéros jetables, jamais ceux d'un vrai client.
  - Tester depuis une session cloud Claude : la sortie Internet tourne sur une quinzaine d'adresses IP, donc des `curl` séparés ne déclenchent jamais la limite. Envoyer toutes les requêtes dans **une seule commande curl** (même connexion, même IP), avec un corps invalide pour ne rien créer : `curl -sS -X POST -H 'Content-Type: application/json' -d '{}' -w '%{http_code} ' $(for i in $(seq 1 8); do printf -- '-o /dev/null https://bodystart-nutrition.fr/api/subscribe '; done)` doit afficher cinq 400 puis des 429.
- **Supabase, droits des nouvelles tables (30/10/2026)** : Supabase n'accorde plus automatiquement les droits aux nouvelles tables, vues et séquences du schéma `public` (ni `anon`, ni `authenticated`, ni `service_role`) ; les tables existantes (migrations 00004 à 00018) gardent les leurs. Toute migration qui crée une table ou une vue dans `public` ajoute donc `grant select, insert, update, delete on public.<table> to service_role;` (le site y accède côté serveur), un `grant` à `authenticated` seulement si le navigateur doit la lire (avec politique RLS), RLS activée, et `grant usage, select on sequence …` pour une colonne serial. Sans ça : erreur 42501 « permission denied for table », même avec la clé service_role. Contrôlé par `src/lib/migrations-supabase.test.ts` à partir de la migration 00019. Ne pas réactiver « Automatically expose new tables » dans le tableau de bord Supabase.
- Les tokens clients sont en localStorage + cookie sync (pour le middleware)
- Cookie consent banner RGPD en place (`CookieBanner.tsx`) avec 3 options : accepter / refuser / personnaliser
- **Carte cadeau en ligne (22/12/2026)** : reconnue par `Product.isGiftCard` seulement (`lib/carte-cadeau.ts`). Une par panier, quantité 1 (`CartContext` retire les autres : l'API Storefront ne limite rien). Hors barre de livraison offerte, plafond de cagnotte, commissions parrain et ambassadeur (webhook), blocs automatiques, suggestions et llms.txt ; sur sa fiche, ni livraison, ni retrait, ni retour, ni stock. Un panier de carte seule n'a ni choix de livraison ni point relais. Flux Google : étiquette `exclu-google` à poser sur le produit. Le code d'une carte se tape au paiement Shopify, jamais sur le site. Validité affichée (fiche et FAQ) : `VALIDITE_CARTE`, à garder égale à l'expiration réglée dans l'admin Shopify.
- **Programme partenaires (22/12/2026), éteint** : coachs, clubs, salles, créateurs. Interrupteur `src/lib/partenaires/ouverture.ts` (jamais ouvert sans la cagnotte). Code à −5 % créé dans Shopify quand le partenaire accepte l'accord dans son espace client ; commission 5 / 7 / 10 % selon ses ventes des 3 derniers mois, versée dans sa cagnotte (origine `partner`, valable jusqu'au 31/12 de l'année suivante), avec un taux minimum par partenaire. Conservation : coordonnées effacées 5 ans après la fin, accord et ventes gardés 10 ans (l'effacement à 10 ans n'est pas automatisé, rien à faire avant 2037). Base : migrations 00028 à 00030, à coller avec `supabase/cagnotte/partenaires.sql` (fabriqué par `node scripts/cagnotte-sql.mjs`). Changer un mot de l'accord (`lib/partenaires/accord.ts`) demande une nouvelle version : le texte accepté est gardé en base, un test le contrôle. Écran de l'équipe : `/account?tab=admin`. Les anciens ambassadeurs (table `ambassadors`) restent à part jusqu'à leur passage.
- **Origine de la visite (23/12/2026)** : `lib/origine-visite`, trois attributs de panier recopiés sur la commande (`_origine`, `_campagne`, `_arrivee`). Seulement avec un accord « mesure d'audience » donné sur un bandeau version 3 (`isOrigineGranted`, `lib/consent`) ; clé `bs-origine`, 30 jours au plus ; effacée de l'appareil et du panier au retrait de l'accord. Toute écriture d'attributs du panier passe par `ecrireAttributs` (CartContext, une à la fois) : `cartAttributesUpdate` remplace tout.
- **Livraison choisie au paiement (25/12/2026)** : décision de l'utilisateur, après essai du module natif Shopify « Points de retrait » (Mondial Relay et Chronopost, carte et horaires). Le panier ne demande plus rien, sauf le retrait.
  - **Tarifs et seuils : `lib/shipping` seulement** (point relais 5,90 €, offert dès 70 € ; domicile 8,90 €, offert dès 110 € ; retrait gratuit ; locale 8,99 €). Shopify doit dire la même chose : tarif « Domicile » dans Expédition, module « Points de retrait » pour les relais. Le métachamp `bodystart.paliers_cadeaux` ne sert plus qu'aux cadeaux : une ligne « livraison » y est ignorée.
  - Retrait : `lib/retrait`. La case pose `__click_and_collect` (lu par l'équipe et `lib/compte`) et, avant d'ouvrir le paiement, la préférence `PICK_UP` du panier (`poserMode`, 4 s au plus, jamais bloquant). `cartBuyerIdentityUpdate` efface l'e-mail et le compte s'ils ne sont pas redonnés.
  - **Paiement prérempli du client connecté (28/12/2026)** : `lib/connexion-code/preremplir`, côté serveur. Compte et adresse par défaut (`oneTimeUse`, déjà dans son carnet) posés sur le panier ; lien relu au clic, avec `sso=silent`. Règles de Shopify relevées sur de vrais paniers : une adresse hors de France met les prix à 0 et retire les codes (jamais posée) ; une adresse en mode « Expédier » ajoute le port à `totalAmount`, d'où `totalSansPort` dans le tiroir. La déconnexion vide compte et adresse, jamais écrites dans un journal. **Ne pas ouvrir d'avance l'onglet des relais** (`PICKUP_POINT` + `coordinates`) : essayé sur iPhone, il s'affiche sans aucun point, position juste. Une adresse se tape dans `ui/ChampAdresse` (propositions de l'IGN, domaine autorisé dans la CSP, vérifié par `lib/csp.test`).
  - Boutons de paiement rapide en haut du paiement (Apple Pay, PayPal…) : Shopify n'y propose pas les points relais, sauf Shop Pay (help.shopify.com, « pickup-points »). Le client choisit son relais, puis paie avec Apple Pay à la dernière étape : /faq et /livraison le disent.
  - « Ajoute une barre : point relais offert » (`barreUtile`, `lib/livraison-panier`) : seulement si une Crunch Bar en stock suffit, sans remise au panier, et jamais un parfum qui sert de cadeau. Vérifié sur de vrais paniers (69,80 € + barre = 72,70 €, le cadeau reste offert).
  - Délai annoncé : « 2 à 3 jours ouvrés » pour les deux réseaux de relais (Gestion). Chronopost n'est pas encore mesuré : comparer aux premiers colis.
  - Un panier enregistré avant garde un ancien point relais : `CartContext` le retire (`sansAncienRelais`).
- **Lien vers une variante (23/12/2026)** : `/products/x?variant=ID` est servi par la route `/products/[handle]/v/[variante]` (rewrite `beforeFiles` de `next.config`), en ISR comme la fiche : bon prix, bonne photo et bon choix dès le HTML. Le contenu des deux routes est `components/product/v2/FicheProduit`. Pré-générées : les seules variantes dont le prix diffère de la fiche d'ouverture (`variantesAutrePrix`). Ne jamais lire `searchParams` dans la fiche : elle sortirait du cache.
- **Lien et kit d'un partenaire (23/12/2026)** : `/avec/CODE` (ou `?avec=CODE` sur toute page) garde le mot du code 30 jours sur l'appareil (`bs-code-lien`, `lib/partenaires/lien.ts`) et `CodeDuLien` le pose dans le panier, seulement s'il est actif (`/api/partenaires/code`) et si aucun code n'y est déjà. Un bon de cagnotte prend sa place, le code revient si le bon est retiré. Écrire les codes du panier avec `poserCodes` (même file que les quantités et les cadeaux). Kit : images de `public/partenaires/`, le code est écrit dans le cadre par le navigateur (`lib/partenaires/image-kit.ts`), aucune image à préparer par partenaire.
- **Couper un bandeau sans mise en ligne (23/12/2026)** : un bandeau de `lib/fermetures` qui a une `cle` disparaît quand cette clé est écrite dans le métachamp boutique `bodystart.bandeau_coupe` (texte, clés séparées par des virgules). Le header vérifie en direct (`/api/bandeau`, gardé 30 s), le HTML suit en 15 min. Le vider remet le bandeau.
- **Cartes produit en bas des guides (23/12/2026)** : `lib/shopify/cartes-guide.ts`, les produits cités dans le guide (liste `products`, puis liens du texte), 6 au plus, en stock d'abord ; un guide qui n'en cite aucun montre le stock de son premier rayon. Shopify illisible : simples liens.
- **Pages de marque (23/12/2026)** : `/marques/[slug]`, textes dans `content/marques.ts` (DY Nutrition, PER4M). Produits lus par marque exacte (vendor Shopify), publiés et en stock, dans l'ordre de `ordonnerMarque` (protéines et gainers, EAA, créatine et glutamine, santé, le reste ; ventes dans chaque groupe) ; jamais « revendeur officiel », jamais « bientôt de retour ». Une marque ajoutée au fichier entre seule dans le plan du site, llms.txt, le pied de page et ses fiches.
- **Prix et stock dans les guides (23/12/2026)** : bloc `comparatif` (prix, prix par dose, prix pour 1 000 kcal ou 30 g de glucides) calculé au rendu depuis Shopify, `lib/blog-produits.ts`. Une phrase qui dépend des prix ou du stock s'écrit entre `{{moinscher:bloc:dose|reference:handle}}`, `{{enstock:handle}}` ou `{{epuise:handle}}` et `{{fin}}` : elle disparaît seule quand elle devient fausse. Produit épuisé : « en rupture » (jamais « bientôt de retour » sans date connue) ; retiré du site : sa ligne disparaît.
  - Guide qui parle du stock (26/12/2026) : champ `calculs` de l'article (`lib/calculs-guide`, lecture dans `lib/shopify/calculs-guide`), blocs `calcul` (tableau) et `cartes`, jetons `{{calcul:…}}` et `{{si:…}}`. En stock seulement, sans OstroVit ni étiquette `arrete` ; une section vidée perd son titre. « Whey sans caséine » se lit dans `custom.composition`, pas dans les étiquettes (la whey PER4M contient du lait écrémé sans porter `caseine`).
  - « En rayon aujourd'hui » (/stores, page Yvelines) : `lib/en-rayon`. Antidopage (/faq, llms.txt) : `lib/antidopage`, mot pour mot, ne rien ajouter.
- **Retour en stock (23/12/2026)** : l'e-mail ouvre la fiche sur la variante attendue (`?variant=`) et ne dit « Il n'y en a pas beaucoup » que si 1 à 5 sont vendables en ligne à l'envoi (`STOCK_RARE`, `lib/stock-alerts/core.ts`). Bilan sans donnée personnelle dans deux métachamps boutique, lisibles avec le connecteur Shopify : `bodystart.alertes_stock` (chaque matin, cron sweep : personnes qui attendent par variante, avec les titres, e-mails partis, dernier envoi) et `bodystart.alertes_stock_webhook` (dernière alerte de stock reçue de Shopify et dernière refusée, une écriture par jour au plus).
- **Page /caisse (23/12/2026)** : la boutique n'imprime pas de ticket, le client scanne un QR juste après avoir payé et ajoute son achat à sa cagnotte. Mêmes calculs que la caisse (`traiterCommandePayee`, paramètre `membre`) ; une vente ne compte qu'une fois, même si l'équipe ajoute ensuite le client dans Shopify. Le numéro n'est pas vérifié : ne jamais répondre s'il est connu, ni montrer un nom, un solde ou un historique. Fermer la page seule : métachamp boutique `bodystart.caisse_coupee` = `oui` (rouvrir : `non`). Journal sans donnée personnelle : `bodystart.cagnotte_alertes_caisse`. E-mail facultatif (29/12/2026) : ni cherché, ni écrit sur une fiche au comptoir ; il sert à la première connexion par code, quand le client retape son mobile (`lib/fidelite/retrouver`). Seul celui qui a OUVERT la cagnotte sur /caisse peut la retrouver ainsi, ou avec le numéro de cette vente-là (`lib/fidelite/ouverture-caisse`, Upstash, un an, e-mail en empreinte) : ne jamais accepter un autre achat ajouté par /caisse comme preuve, il suffirait de taper le mobile d'un autre pour prendre sa cagnotte. Anciens membres : reliés par l'équipe (/staff/caisse).
- **Produit arrêté (24/12/2026)** : étiquette Shopify `arrete`, posée par Boutique sur le produit entier (`lib/produit-arrete`). Tant qu'il reste du stock, rien ne change. Tout à zéro : « Ce produit ne sera pas réapprovisionné. », sans « Me prévenir » (`/api/stock-alert` refuse aussi, 410).
- **Alertes de vente Shopify (24/12/2026)** : la clé de signature dépend de qui a créé l'alerte. `SHOPIFY_WEBHOOK_SECRET` est celle de l'application du site : le site n'accepte que les alertes créées **par cette application** (ORDERS_PAID vers `/api/loyalty/shopify-webhook`, ORDERS_UPDATED vers `/api/loyalty/shopify-webhook-refund`, alerte de stock). Celles créées à la main dans l'admin (Paramètres → Notifications → Webhooks) sont signées avec une autre clé et refusées (401) ; elles sont invisibles de l'application, et inversement. Dans la nuit du 24/12, un nettoyage écrit par le site a supprimé les deux bonnes : la cagnotte ne recevait plus rien. **Aucun code ne supprime ni ne modifie une alerte Shopify** ; seul `lib/fidelite/alertes-vente.ts` en crée, ces deux-là (contrôlé par `veille.test.ts`). `/api/fidelite/veille`, toutes les heures : recrée celles qui manquent, compare les ventes payées à celles reçues, écrit le résultat dans `bodystart.cagnotte_ventes_manquantes` (« ok » ou « ALERTE » ; une vente sans client n'alerte que si aucune vente plus récente n'est arrivée). Une vente jamais reçue est créditée dès qu'une note est ajoutée à la commande dans Shopify (après 10 minutes, dans les 30 jours, jamais avant l'ouverture).
- **Cagnotte, commandes d'avant l'activation (24/12/2026)** : une commande du site sans compte n'est pas créditée (`unknown_customer`). À l'activation (`me/enroll`, `me/ticket`), `lib/fidelite/avant-activation.ts` ajoute celles du compte Shopify des 30 derniers jours, aux règles actuelles et sans bonus de parrainage. Un échec ne bloque pas l'activation ; la commande est encore rattrapée si Shopify la met à jour ensuite (`rattraperCommande`).
- **Panier (28/11/2026)** : `CartContext` ne recrée un panier que si Shopify dit que l'ancien n'existe plus (`lib/panier-ajout.ts`) ; sur une erreur passagère, panier et identifiant restent intacts et rien n'est annoncé comme ajouté. CreateCart et AddToCart lisent `userErrors` et `warnings` (rupture, ajout partiel). `/api/contact` répond 502 si l'e-mail de la boutique ne part pas.
- **Espace client (22/12/2026)** : `/account` est un seul écran (`components/account/TableauDeBord`) : commande en cours, carte noire de la cagnotte, achats, mouvements, parrainage, raccourcis. `?tab=` ne sert plus qu'aux sous-pages (`addresses`, `profile`, `ambassador`, `admin`) ; `orders`, `cagnotte` et `referral` mènent à leur section. Lecture des commandes et des mouvements dans `lib/compte.ts` (testé) : statuts en français, montant payé après remises (jamais le prix du jour), annulation toujours en négatif. Shopify ne dit ni « livrée » ni « prête en boutique » à ces comptes : ne pas l'afficher ; une commande expédiée sort du suivi après 14 jours. La colonne droite de la carte recevra les niveaux de la nouvelle cagnotte, rien ne les annonce avant l'ouverture. Côté serveur, la session lit `GET_CUSTOMER_SESSION` (sans les commandes)
- **Connexion par code reçu par e-mail (22/12/2026)** : `lib/connexion-code` (Customer Account API, OAuth PKCE, client public). Allumée par `IDENTIFIANT` dans `config.ts` (Client ID de la vitrine Headless « Connexion clients », public) ; vide = connexion par mot de passe, c'est le retour en arrière. L'e-mail se tape sur `/login`, le code sur la page de Shopify, retour par `/account/authorize` (adresse déclarée dans l'admin Shopify, avec l'origine du site : la changer là-bas aussi). Jetons dans des cookies httpOnly, jamais lus par la page : tout passe par `/api/compte/*` ; `avecJeton()` renouvelle seul. Panne de Shopify = session gardée, refus = déconnexion. Le panier et le paiement ne dépendent jamais de cette session. Shopify n'y laisse changer que prénom, nom et adresses. Requêtes à valider contre `customer-account.schema.json` de `@shopify/hydrogen`
- **Aperçus Vercel** : `lib/apercu.ts`, aucune écriture de la cagnotte (activation, téléphone, bons) depuis un aperçu
- **Nouvelle cagnotte (décembre 2026), OUVERTE** : interrupteur unique `lib/fidelite/ouverture.ts`. L'éteindre d'urgence : `false`, et couper BON5 / BON10 / BON20 dans Shopify au même moment ; une vente faite pendant la coupure n'est pas créditée. Installée avec : `supabase/cagnotte/installer.sql` collé dans la base (« OK, 6 sur 6 », rejouable, retour dans `retour-arriere.sql`), les codes BON5 / BON10 / BON20 et leurs segments (étiquettes `cagnotte-5`, `-10`, `-20`) dans Shopify, l'essai en caisse. Règle dans `lib/fidelite/regles.ts` (niveaux, bons) et les migrations 00025 à 00027. **Forfait Shopify Basic : le site ne reçoit ni téléphone, ni e-mail, ni nom** (webhooks compris) ; demander un de ces champs fait refuser toute la requête. Il peut chercher une fiche par numéro (`lib/fidelite/fiches.ts`). En caisse, la cagnotte est donc rattachée à la fiche Shopify de la vente (`phone` = `fiche:<id>`). Alertes attendues dans l'admin : paiement (`/api/loyalty/shopify-webhook`) et mise à jour (`…-refund`) de la commande ; journal dans les métachamps boutique `bodystart.cagnotte_alertes_*` (30 dernières par sujet, sans donnée personnelle). Niveaux Argent, Or, Platine, Diamant ; cadeau Diamant par étiquette et code de l'année (`cagnotte-diamant-27`, DIAMANT27, à créer chaque année). Essai en caisse, cagnotte fermée : étiquette Shopify `cagnotte-essai` sur une seule fiche client (`lib/fidelite/essai.ts`), à retirer après. Départ d'un client (CGV 13.10) : `/account?tab=admin`, compte de l'équipe. Un achat appartient au compte client de la commande, jamais au téléphone tapé. Le bon est débité sans refus : le manque devient une dette. Ancien solde : lot `infinity`, dépensé en dernier. Une cagnotte est reliée à deux fiches Shopify au plus : le compte en ligne (`shopify_customer_id`) et la fiche de caisse (`shopify_caisse_id`, trouvée par le numéro). Après toute modification des migrations 00019 à 00027 : `node scripts/cagnotte-sql.mjs`. Voir les écrans ouverts en local : `NEXT_PUBLIC_CAGNOTTE_OUVERTE=1`
- JSON-LD en place : Organization + LocalBusiness dans le layout Nutrition, Product + BreadcrumbList sur les pages produit et collection
- **SEO 2 (10/2026)** :
  - Fiche : `lib/jsonld/product.ts`. Une variante = Product + Offer ; plusieurs = ProductGroup + une entrée par variante (Google interdit l'AggregateOffer pour des variantes). gtin13/gtin12 depuis le code-barres (clé GS1 vérifiée), sku = SKU Shopify ou id de variante (= g:id du flux Merchant). `variesBy` size quand une option Poids/Format/Taille/Contenance varie (la saveur n'a pas de propriété schema.org). Aucun Product sans image. Flux Google (`lib/shopify/flux-google` + `lib/google-feed`, `lib/titre-google`) : `/google-feed.xml` (source produits de Merchant Center en direct depuis le 15/10/2026) et `/google-stock-boutique.xml` (stock de Coignières, fiches locales gratuites). Présence : publié sur BodyStart Site, moins l'étiquette `exclu-google`, la réserve (métachamp `seo.hidden` = 1, quel que soit le canal), `MARQUES_HORS_GOOGLE` (OstroVit) et les coffrets hors période. Lien avec `?variant=`. Contrôle : `node .claude/skills/verif-prod/scripts/flux-google.mjs [--url …]`. Ne pas changer leur format sans prévenir Claude Gestion.
  - Pages d'une famille de protéines (22/12/2026) : `/categories/gainers`, `/categories/clear-whey`, `/categories/whey-isolate`. Textes dans `lib/sous-rayons.ts`, page `components/liste/PageSousRayon`, même route que les rayons. Tableau comparatif calculé depuis les fiches (`lib/comparatif`, `lib/valeurs-comparables` : métachamps `custom.valeurs_nutritionnelles` et `custom.format`), jamais un prix ni un nombre dans le code ; un format épuisé n'a pas de ligne, un rayon vide propose d'autres protéines. Prix par dose : doses entières, comme sur la fiche ; pour 30 g : au prorata. `?tag=` de /products reste un filtre (canonique /products, pas de redirection).
  - Fil d'Ariane visible + JSON-LD « Accueil > Rayon > Fiche », rayon et 1-2 guides par fiche dans `lib/rayon-fiche.ts`. « À prendre avec » : un seul produit par famille, donc souvent 3 cartes ; parmi les 3 meilleures ventes de chaque famille, selon la fiche.
  - Catalogue paginé en chemins (`/products/page/N`, ISR) et pas en `?page=` (lirait la requête, plus de cache CDN).
  - IndexNow (`lib/indexnow.ts`) : ne soumet que les URL nouvelles, modifiées ou retirées. Fiche = empreinte titre/description/prix/dispo, pas updatedAt (changé à chaque vente). État dans Upstash (`indexnow:etat`). Le webhook `products/update` vers `/api/indexnow/webhook` est créé par le site (`lib/fidelite/alertes-vente`, chaque heure) ; celui de l'admin est signé avec une autre clé et toujours refusé.
  - Texte alternatif des images produit : `lib/alt-produit.ts` (« [Produit] [marque] [format], BodyStart Nutrition », texte Shopify prioritaire).
- Error boundaries sur les routes root, nutrition, et account
- Loading skeletons sur account et search seulement (pages dynamiques) ; jamais de `loading.tsx` sur une page ISR (voir Performance mobile)
- **Phase 3 Coaching** : Stripe Checkout (one-shot + subscription) pour 5 produits coaching, webhook pour activation/désactivation automatique
- Les clients coaching reçoivent automatiquement un code promo -15% (`COACH-XXXXXXXX`) via l'Admin API Shopify (discount codes)
- Espace coaching dans `/account/coaching` : dashboard, détail programme, suivi de progression (formulaire workout logging)
- Pages publiques coaching : `/coaching` (home marketing), `/coaching/programmes` (catalogue détaillé), `/coaching/tarifs` (comparatif + boutons checkout)
- Le catalogue coaching est défini dans `src/lib/stripe/types.ts` → `COACHING_PRODUCTS` avec les vrais Price IDs Stripe
