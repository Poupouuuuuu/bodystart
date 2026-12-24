'use client'

// STANDBY 2026-05-23 : coaching masque (cf. middleware redirect 301), le
// panier est nutrition seulement. Dessin de la refonte 2027 (maquette du
// 22/12/2026) : jauge en haut, articles et suggestions qui défilent, puis mode
// de réception, total et bouton toujours à l'écran.
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import Link from 'next/link'
import { X } from 'lucide-react'
import { useCart } from '@/hooks/useCart'
import { useCadeaux } from '@/hooks/useCadeaux'
import { formatPrice, cn } from '@/lib/utils'
import { BODY_START_STORES } from '@/lib/shopify/types'
import { FREE_SHIPPING_THRESHOLD_CENTS } from '@/lib/shipping'
import { attributsReception, lireReception, LIVRAISON_ATTRIBUTE_KEYS, type Reception } from '@/lib/mondialRelay'
import { familyOf, type Family } from '@/lib/merchandising'
import { CagnotteCartWidget } from './CagnotteCartWidget'
import CodeLienPanier from './CodeLienPanier'
import AjoutsPanier from './AjoutsPanier'
import JaugePanier, { JaugeLivraison } from './JaugePanier'
import LignePanier from './LignePanier'
import ReceptionPanier, { rappelReception } from './ReceptionPanier'
import DatesLimitesNoel from '@/components/fetes/DatesLimitesNoel'
import { datesLimitesActives } from '@/lib/fermetures'
import { CADEAU_ATTR, baseLivraison } from '@/lib/paliers'
import { accrochePalier, choisirAjouts, creatineDuPanier, offreUnShaker, rappelModeAuPaiement } from '@/lib/panier-affichage'
import { livraisonPrete } from '@/lib/livraison-paiement'
import { DELAI_LIVRAISON_MS } from '@/context/CartContext'
import { choisirSuggestion, palierFranchi } from '@/lib/paliers/suggestion'
import { estLigneCarte, panierCarteSeule, sousTotalHorsCarte } from '@/lib/carte-cadeau'
import { gaBeginCheckout } from '@/lib/analytics'

const activeStore = BODY_START_STORES.find((s) => s.isActive)
const FREE_SHIPPING_THRESHOLD = FREE_SHIPPING_THRESHOLD_CENTS / 100

// « Tu peux ajouter » : réponse minimale de /api/cross-sell, produits à une
// seule déclinaison (ajout direct, sans choix de parfum).
type CrossSellItem = {
  handle: string
  title: string
  image: string | null
  price: string
  currency: string
  variantId: string | null
  /** Famille (lib/merchandising) : pas de suggestion concurrente d'un article du panier. */
  family?: Family
  /** Identifiant numérique du produit (base des cadeaux, lib/paliers/suggestion). */
  productId?: string
}

/** Réponse de /api/cross-sell : best-sellers, petits articles et variantes cadeaux (null = inconnues). */
type CrossSellData = { items: CrossSellItem[]; creatine: CrossSellItem | null; petits: CrossSellItem[]; cadeaux: Set<string> | null }

export default function CartDrawer() {
  const { cart, isOpen, isLoading, isInitializing, closeCart, addItem, updateItem, flushCartUpdates, removeItem, setCartAttributes, cocherLivraison, relayPickup } = useCart()

  /** Retrait, point relais ou domicile ; null tant que le client n'a pas choisi. */
  const [reception, setReception] = useState<Reception | null>(null)
  /** « Commander » touché : le mode de livraison se pose, puis le paiement s'ouvre. */
  const [depart, setDepart] = useState(false)

  // ─── Cross-sell (fetch LAZY à la 1re ouverture du panier) ───
  const [crossSellData, setCrossSellData] = useState<CrossSellData | null>(null)
  const [addingCross, setAddingCross] = useState<string | null>(null)
  const crossSellFetched = useRef(false)
  useEffect(() => {
    if (!isOpen || crossSellFetched.current) return
    crossSellFetched.current = true
    fetch('/api/cross-sell')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!Array.isArray(j?.items)) return
        setCrossSellData({
          items: j.items as CrossSellItem[],
          creatine: (j.creatine as CrossSellItem | null) ?? null,
          petits: Array.isArray(j.petits) ? (j.petits as CrossSellItem[]) : [],
          cadeaux: Array.isArray(j.cadeaux) ? new Set(j.cadeaux as string[]) : null,
        })
      })
      .catch(() => {
        // best-effort : sans réponse, la section reste simplement masquée.
      })
  }, [isOpen])

  // ─── Quantités optimistes + debounce (retour client mobile 2026-07) ───
  // Avant : chaque tap +/- = une mutation Shopify bloquante (~0,5-1s sur 4G),
  // tout le panier grisé, les taps rapides avalés. Maintenant : le chiffre
  // change immédiatement, UNE mutation part 350 ms après le dernier tap
  // (dernière valeur gagnante), seule la ligne concernée s'estompe.
  const [pendingQty, setPendingQty] = useState<Record<string, number>>({})
  const [syncingLines, setSyncingLines] = useState<Record<string, boolean>>({})
  const qtyTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

  const changeQty = (lineId: string, serverQty: number, delta: number) => {
    const current = pendingQty[lineId] ?? serverQty
    const next = Math.max(1, current + delta)
    if (next === current) return
    setPendingQty((p) => ({ ...p, [lineId]: next }))
    const existing = qtyTimersRef.current[lineId]
    if (existing) clearTimeout(existing)
    qtyTimersRef.current[lineId] = setTimeout(() => {
      delete qtyTimersRef.current[lineId]
      setSyncingLines((s) => ({ ...s, [lineId]: true }))
      void updateItem(lineId, next).finally(() => {
        setSyncingLines((s) => {
          const n = { ...s }
          delete n[lineId]
          return n
        })
        // On ne rend la main au chiffre serveur que si aucun nouveau tap
        // n'est reparti en debounce entre-temps (sinon flash de l'ancienne valeur).
        if (!qtyTimersRef.current[lineId]) {
          setPendingQty((p) => {
            const n = { ...p }
            delete n[lineId]
            return n
          })
        }
      })
    }, 350)
  }

  useEffect(() => {
    const timers = qtyTimersRef.current
    return () => {
      Object.values(timers).forEach(clearTimeout)
    }
  }, [])

  // Le choix de réception vit dans les attributs du panier Shopify (persisté),
  // pas dans cet état local. Sans cette synchronisation, l'écran réafficherait
  // « Livraison » alors que le paiement partirait en retrait.
  const receptionPanier = lireReception(cart?.attributes)
  useEffect(() => {
    setReception(receptionPanier)
  }, [receptionPanier])
  const isClickAndCollect = reception === 'retrait'

  // Panier de cartes cadeaux seulement : rien à livrer ni à retirer (code
  // envoyé par e-mail). Le choix livraison / retrait et le point relais sont
  // masqués, et ce qui était déjà choisi est retiré de la commande : sinon la
  // boutique recevrait une carte marquée « retrait » ou « point relais ».
  const carteSeule = panierCarteSeule(cart)
  const modeAEffacer = carteSeule && receptionPanier !== null
  useEffect(() => {
    if (!modeAEffacer) return
    setCartAttributes(
      [
        { key: '__click_and_collect', value: 'false' },
        { key: 'pickup_location_id', value: '' },
      ],
      { remove: LIVRAISON_ATTRIBUTE_KEYS }
    ).catch(() => {
      /* message déjà affiché par setCartAttributes ; le paiement reste possible */
    })
    // setCartAttributes change à chaque panier : seul le passage à « à effacer » compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modeAEffacer])

  // Paliers cadeaux (métachamp bodystart.paliers_cadeaux) : barre de
  // progression + lignes cadeaux tenues à jour. Masqué si /api/paliers échoue.
  const cadeaux = useCadeaux({ retraitBoutique: isClickAndCollect })

  // Verrou scroll quand le panier est ouvert : sinon la molette scrolle
  // l'arrière-plan. On verrouille <html> ET <body> car l'élément scrollable du
  // document est <html> (documentElement) en mode standards — body seul ne
  // suffit pas. Restauré à la fermeture/démontage. (overscroll-contain sur la
  // zone scrollable empêche en plus le scroll-chaining.)
  useEffect(() => {
    if (!isOpen) return
    const html = document.documentElement
    const body = document.body
    const prevHtml = html.style.overflow
    const prevBody = body.style.overflow
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    return () => {
      html.style.overflow = prevHtml
      body.style.overflow = prevBody
    }
  }, [isOpen])

  // ─── A11y clavier (sprint 4) : le drawer avait role="dialog" aria-modal
  // sans RIEN derrière — pas d'Escape, focus resté derrière l'overlay, Tab
  // qui parcourait la page masquée. C'est le chemin d'achat principal.
  const panelRef = useRef<HTMLDivElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const receptionRef = useRef<HTMLDivElement>(null)
  const restoreFocusRef = useRef<HTMLElement | null>(null)

  // inert quand fermé : le drawer est juste translate-x-full (hors écran mais
  // dans le DOM) — sans inert, tous ses boutons restent tabbables sur CHAQUE page.
  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    if (isOpen) panel.removeAttribute('inert')
    else panel.setAttribute('inert', '')
  }, [isOpen])

  // Ouverture : mémorise l'élément actif puis focus le bouton Fermer.
  // Fermeture : restaure le focus à l'élément déclencheur.
  useEffect(() => {
    if (isOpen) {
      restoreFocusRef.current = document.activeElement as HTMLElement | null
      closeBtnRef.current?.focus()
    } else {
      restoreFocusRef.current?.focus?.()
      restoreFocusRef.current = null
    }
  }, [isOpen])

  // Escape ferme + focus trap (Tab boucle dans le panneau).
  useEffect(() => {
    if (!isOpen) return
    function onKeyDown(e: KeyboardEvent) {
      // Une modale est-elle ouverte AU-DESSUS du drawer (picker point relais
      // monté DANS le panneau, popup newsletter, lightbox) ? Alors on lui cède
      // entièrement le clavier : sans ce garde, UN Escape dans le picker
      // fermait le picker ET tout le panier (2 listeners document).
      const otherDialogOpen = Array.from(
        document.querySelectorAll('[role="dialog"][aria-modal="true"]')
      ).some(
        (d) =>
          d !== panelRef.current &&
          !d.hasAttribute('inert') &&
          d.getAttribute('aria-hidden') !== 'true'
      )
      if (otherDialogOpen) return

      if (e.key === 'Escape') {
        closeCart()
        return
      }
      if (e.key !== 'Tab' || !panelRef.current) return
      const focusables = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])'
      )
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement
      if (e.shiftKey && (active === first || !panelRef.current.contains(active))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isOpen, closeCart])

  const items = cart?.lines?.nodes ?? []
  const isEmpty = items.length === 0

  // Livraison offerte : cartes cadeaux hors du compte, après remises, comme le
  // tarif Shopify. Le palier du métachamp fait foi ; absent en mode retrait.
  const remisesCommande = (cart?.discountAllocations ?? []).reduce((s, a) => s + parseFloat(a.discountedAmount.amount), 0)
  const palierLivraison = cadeaux.etat.etats.find((e) => e.palier.type === 'livraison')
  const seuilLivraison = palierLivraison?.palier.montant ?? FREE_SHIPPING_THRESHOLD
  const totalLivraison = palierLivraison?.base ?? baseLivraison(sousTotalHorsCarte(cart), remisesCommande)
  const portOffert = totalLivraison >= seuilLivraison
  const rappelPaiement = rappelModeAuPaiement(reception, portOffert)

  // « Tu peux ajouter » (lib/panier-affichage), recalculé à chaque changement
  // du panier : un produit ajouté disparaît aussitôt de la liste.
  const handlesPanier = new Set(items.map((i) => i.merchandise.product.handle))
  const famillesPanier = new Set<Family>(items.filter((i) => !estLigneCarte(i)).map((i) => familyOf(i.merchandise.product)))
  // Jamais à plein prix un cadeau d'un palier atteint (créatine de la Black Week, 21/11/2026).
  const cadeauxAtteints = new Set(
    cadeaux.etat.etats
      .filter((e) => e.palier.type === 'cadeau' && e.atteint)
      .flatMap((e) => (e.palier.variantes ?? []).map((v) => v.id))
  )
  // Un petit article pour le prochain palier, s'il manque peu (lib/paliers/suggestion).
  const suggestion =
    cadeaux.visible && crossSellData && !carteSeule
      ? choisirSuggestion({
          etats: cadeaux.etat.etats,
          candidats: [...crossSellData.petits, ...crossSellData.items],
          handlesPanier,
          variantesCadeaux: crossSellData.cadeaux,
          baseCadeau: cadeaux.baseCadeau,
        })
      : null
  // Une protéine ou un gainer sans créatine : la créatine d'abord, avec le palier qu'elle fait atteindre.
  const creatine = carteSeule ? null : creatineDuPanier(crossSellData?.creatine, famillesPanier, cadeauxAtteints)
  const palierCreatine = creatine && cadeaux.visible ? palierFranchi(creatine, cadeaux.etat.etats, cadeaux.baseCadeau, remisesCommande) : null
  const accroche = palierCreatine && accrochePalier(palierCreatine)
  // Shaker offert, déjà gagné ou grâce à l'article proposé : pas de shaker payant à côté.
  const shakerOffert =
    cadeaux.etat.etats.some((e) => e.atteint && e.variantesDispo.length > 0 && offreUnShaker(e.palier)) ||
    offreUnShaker(palierCreatine) ||
    (!!suggestion?.suffit && offreUnShaker(suggestion.palier.palier))
  const ajouts = choisirAjouts({
    articles: crossSellData?.items ?? [],
    premiers: [creatine, suggestion?.article],
    handlesPanier,
    famillesPanier: shakerOffert ? new Set<Family>([...famillesPanier, 'shaker']) : famillesPanier,
    cadeauxAtteints,
  })

  async function addCrossSell(item: CrossSellItem) {
    if (!item.variantId || addingCross) return
    setAddingCross(item.handle)
    try {
      // addItem gère déjà toast + ouverture panier + tracking GA add_to_cart.
      await addItem(item.variantId, 1)
    } finally {
      setAddingCross(null)
    }
  }

  async function choisirReception(mode: Reception) {
    // Une mise à jour à la fois : deux jeux d'attributs ne se croisent pas.
    if (mode === reception || isLoading || !activeStore) return
    setReception(mode)
    // Une seule mise à jour, fusionnée avec les autres attributs du panier.
    const { poser, retirer } = attributsReception(mode, activeStore.shopifyLocationId)
    try {
      await setCartAttributes(poser, { remove: retirer })
      // Dès maintenant, pour que « Commander » n'attende pas ; revérifié au départ.
      cocherLivraison(mode).catch(() => {})
    } catch {
      // Échec réseau (setCartAttributes re-throw) : retour à la vérité du
      // panier, sinon l'écran affiche « Retrait » alors que le paiement
      // partirait en livraison, avec des frais de port surprise.
      setReception(receptionPanier)
    }
  }

  function retirerLigne(id: string, montantCadeau: number | null) {
    // Purge les quantités en attente de la ligne : sinon une mutation partirait après coup.
    clearTimeout(qtyTimersRef.current[id])
    delete qtyTimersRef.current[id]
    setPendingQty((p) => {
      const n = { ...p }
      delete n[id]
      return n
    })
    if (montantCadeau) cadeaux.retirerCadeau(id, montantCadeau)
    else void removeItem(id)
  }

  function allerAuPaiement(e: MouseEvent<HTMLAnchorElement>) {
    if (!cart) return
    // Marqueur « retour checkout » : si l'utilisateur revient du
    // checkout Shopify avec « précédent » et que la page se
    // recharge, CartContext rouvre le panier (retour client 2026-07).
    try {
      sessionStorage.setItem('bs-reopen-cart', String(Date.now()))
    } catch {
      /* navigation privée : tant pis, pas de réouverture */
    }
    // Quantités encore en debounce ou en vol : on retient la
    // navigation le temps de pousser les mutations — sinon le
    // checkout Shopify chargerait une quantité périmée.
    const pendingIds = Object.keys(qtyTimersRef.current)
    const mustFlush = pendingIds.length > 0 || Object.keys(syncingLines).length > 0
    // Le mode choisi ici est coché d'avance au paiement (lib/livraison-paiement).
    const aCocher = carteSeule ? null : reception
    if (mustFlush || !livraisonPrete(cart, aCocher)) {
      e.preventDefault()
      if (depart) return
      setDepart(true)
      const flushes = pendingIds.map((id) => {
        clearTimeout(qtyTimersRef.current[id])
        delete qtyTimersRef.current[id]
        const q = pendingQty[id]
        return q != null ? updateItem(id, q) : Promise.resolve()
      })
      void (mustFlush ? Promise.allSettled([...flushes, flushCartUpdates()]) : Promise.resolve())
        // Jamais bloquant : sans réponse à temps, le paiement s'ouvre quand même.
        .then(() => Promise.race([cocherLivraison(aCocher), new Promise<null>((r) => setTimeout(r, DELAI_LIVRAISON_MS, null))]))
        .catch(() => null)
        .then((url) => {
          window.location.href = url ?? cart.checkoutUrl
          setTimeout(() => setDepart(false), 3000) // retour arrière : le bouton redevient normal
        })
    }
    // GA4 begin_checkout avant redirection vers le checkout Shopify
    // (no-op sans consentement ; n'empêche jamais la navigation).
    try {
      gaBeginCheckout(
        // Cadeaux des paliers exclus : ce ne sont pas des achats.
        cart.lines.nodes.filter((l) => !l.attributes?.some((a) => a.key === CADEAU_ATTR)).map((l) => ({
          item_id: l.merchandise.product.handle,
          item_name: l.merchandise.product.title,
          price: parseFloat(l.merchandise.price.amount),
          quantity: l.quantity,
          item_variant:
            l.merchandise.title && l.merchandise.title !== 'Default Title'
              ? l.merchandise.title
              : undefined,
        })),
        parseFloat(cart.cost.subtotalAmount.amount)
      )
    } catch {
      /* tracking best-effort */
    }
  }

  return (
    <>
      {isOpen && <div className="fixed inset-0 z-40 animate-fade-in bg-ink/40" onClick={closeCart} aria-hidden="true" />}

      {/* Téléphone ou écran bas : tout le tiroir défile, le total et le bouton
          restent collés en bas. Ordinateur : seuls les articles défilent
          (.tiroir dans globals.css). */}
      <div
        ref={panelRef}
        className={cn(
          'tiroir fixed right-0 top-0 z-50 flex h-full w-full flex-col bg-white px-5 pt-[max(0.75rem,env(safe-area-inset-top))] text-ink transition-transform duration-300 ease-out sm:w-[430px] sm:rounded-l-3xl',
          isOpen ? 'translate-x-0' : 'translate-x-full'
        )}
        // h-full = repli ; 100dvh suit la barre d'adresse des téléphones.
        style={{ height: '100dvh' }}
        role="dialog"
        aria-modal="true"
        aria-label="Ton panier"
        aria-hidden={!isOpen}
      >
        <div className="mb-2 flex flex-shrink-0 items-center justify-between">
          <h2 className="text-[28px]">Panier</h2>
          <button ref={closeBtnRef} onClick={closeCart} className="-mr-2.5 grid h-11 w-11 place-items-center" aria-label="Fermer le panier">
            <X className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        {isEmpty && isInitializing ? (
          /* Panier enregistré en cours de chargement : surtout pas « Ton panier
             est vide » (message faux qui fait re-remplir en double). */
          <div className="border-t border-ligne" aria-hidden="true">
            {[0, 1].map((i) => (
              <div key={i} className="grid animate-pulse grid-cols-[76px_1fr] gap-3.5 border-b border-ligne py-3.5">
                <div className="h-[92px] rounded-bouton bg-sage" />
                <div className="space-y-3 pt-1">
                  <div className="h-4 w-3/4 rounded-pastille bg-sage" />
                  <div className="h-3 w-1/3 rounded-pastille bg-sage" />
                </div>
              </div>
            ))}
          </div>
        ) : isEmpty ? (
          <div className="flex flex-col items-start border-t border-ligne pt-9">
            <p className="text-[19px] font-[650]">Ton panier est vide</p>
            <p className="mb-6 mt-2 text-ink-mute">Choisis un produit et son format, il arrive ici.</p>
            <Link href="/products" onClick={closeCart} className="bouton">
              Voir tous les produits
            </Link>
          </div>
        ) : (
          <>
            {carteSeule ? null : cadeaux.visible ? (
              <JaugePanier etat={cadeaux.etat} onAjouter={cadeaux.ajouterCadeau} />
            ) : (
              !isClickAndCollect && <JaugeLivraison valeur={totalLivraison} seuil={seuilLivraison} />
            )}

            <div className="tiroir-articles -mx-5 px-5">
              <ul aria-label="Articles du panier">
                {items.map((item) => {
                  // Ligne cadeau d'un palier : quantité fixe, prix « Offert », choix du parfum.
                  const montantCadeau = Number(item.attributes?.find((a) => a.key === CADEAU_ATTR)?.value) || null
                  const prixAffiche = cadeaux.etat.affiches[item.id]
                  return (
                    <LignePanier
                      key={item.id}
                      item={item}
                      quantite={pendingQty[item.id] ?? item.quantity}
                      enCours={pendingQty[item.id] != null || !!syncingLines[item.id]}
                      fige={isLoading}
                      cadeau={
                        montantCadeau
                          ? { etat: cadeaux.etat.etats.find((e) => e.palier.type === 'cadeau' && e.palier.montant === montantCadeau) }
                          : null
                      }
                      // Gratuité posée par Shopify sur un article acheté identique : affichée sur le cadeau (lib/paliers).
                      offert={
                        (montantCadeau !== null && (parseFloat(item.cost.totalAmount.amount) === 0 || prixAffiche === 0)) ||
                        cadeaux.etat.lignesOffertes.includes(item.id)
                      }
                      prixAffiche={prixAffiche}
                      onQuantite={(delta) => changeQty(item.id, item.quantity, delta)}
                      onRetirer={() => retirerLigne(item.id, montantCadeau)}
                      onVariante={(id) => montantCadeau && cadeaux.choisirVariante(montantCadeau, id, item.id)}
                      onOuvrirFiche={closeCart}
                    />
                  )
                })}
              </ul>

              <AjoutsPanier
                articles={ajouts}
                mentions={{
                  ...(suggestion?.suffit && { [suggestion.article.handle]: `et tu atteins ${suggestion.palier.palier.montant}\u00a0€` }),
                  ...(creatine && accroche && { [creatine.handle]: `avec ${accroche}` }),
                }}
                enAjout={addingCross}
                onAjouter={addCrossSell}
                onOuvrirFiche={closeCart}
              />

              {/* Dates limites de Noël (lib/fermetures), retirées seules. */}
              {!carteSeule && <DatesLimitesNoel compact lignes={datesLimitesActives(new Date())} className="mt-4" />}

              <CagnotteCartWidget />

              <p className="pb-5 pt-4 text-[13.5px] text-ink-mute">
                {carteSeule ? 'Paiement sécurisé.' : 'Paiement sécurisé, retour sous 14 jours.'} Une question{'\u00a0'}?{' '}
                <a href={`tel:${activeStore?.phone.replace(/\s/g, '')}`} className="whitespace-nowrap py-3 underline underline-offset-[3px]">
                  {activeStore?.phone}
                </a>
              </p>
            </div>

            {cart && (
              <>
                <div ref={receptionRef} className="flex-shrink-0 border-t border-ligne pt-1 text-[14.5px] text-ink-mute">
                  {carteSeule ? (
                    <p className="flex justify-between py-1.5">
                      Carte cadeau <b className="font-semibold text-ink">Envoyée par e-mail</b>
                    </p>
                  ) : (
                    <ReceptionPanier
                      reception={reception}
                      portOffert={portOffert}
                      seuil={seuilLivraison}
                      enCours={isLoading}
                      onChoisir={(mode) => void choisirReception(mode)}
                    />
                  )}
                  {/* Aucun champ de code sur le site : tout se tape au paiement Shopify. */}
                  {!carteSeule && (
                    <p className="flex justify-between py-1">
                      Code promo ou carte cadeau <b className="font-semibold text-ink">Au paiement</b>
                    </p>
                  )}
                  <CodeLienPanier />
                  {/* Remises (cagnotte, code parrain…) : le client voit ce qui est déduit, pas seulement un total qui change. */}
                  {remisesCommande > 0 && (
                    <p className="flex justify-between py-1">
                      Remises
                      <b className="font-semibold tabular-nums text-ink">
                        −{formatPrice({ amount: remisesCommande.toFixed(2), currencyCode: cart.cost.subtotalAmount.currencyCode })}
                      </b>
                    </p>
                  )}
                </div>

                <div className="tiroir-pied z-10 -mx-5 flex-shrink-0 bg-white px-5 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
                  <p className="flex items-center justify-between py-2 text-[19px] font-bold">
                    <span>
                      Total
                      {/* Téléphone : le choix de réception est plus haut dans le défilement, son coût est rappelé ici. */}
                      {!carteSeule && (
                        <button
                          type="button"
                          onClick={() => receptionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                          className="tiroir-rappel -my-3 py-3 text-left text-[13.5px] font-normal leading-tight text-ink-mute underline underline-offset-[3px]"
                        >
                          {rappelReception(reception, portOffert)}
                        </button>
                      )}
                    </span>
                    <span className="tabular-nums">{formatPrice(cart.cost.totalAmount)}</span>
                  </p>
                  {/* Jamais bloquant : sans point choisi, la boutique prend le plus proche (/livraison, /faq). */}
                  {!carteSeule && reception === 'relais' && !relayPickup && (
                    <p className="pb-2 text-[13.5px] leading-snug text-ink-mute">
                      Pas de point relais choisi{'\u00a0'}: on prendra le plus proche de ton adresse.
                    </p>
                  )}
                  {!carteSeule && rappelPaiement && <p className="pb-2 text-[14.5px] font-semibold leading-snug text-ink">{rappelPaiement}</p>}
                  <a href={cart.checkoutUrl} onClick={allerAuPaiement} aria-busy={depart} className="bouton bouton-achat survol-achat w-full">
                    {depart ? 'Un instant…' : 'Commander'}
                  </a>
                  {/* Porte de sortie au pouce : la croix est hors de portée d'une main sur un grand téléphone. */}
                  <button onClick={closeCart} className="block min-h-[44px] w-full text-center text-[14px] text-ink-mute underline underline-offset-[3px] hover:text-ink">
                    Continuer mes achats
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </>
  )
}
