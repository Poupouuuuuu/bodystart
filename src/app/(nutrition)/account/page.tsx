'use client'

import { Suspense, useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { AdminAmbassadorsPanel } from '@/components/account/AdminAmbassadorsPanel'
import AdressesCompte from '@/components/account/AdressesCompte'
import { AmbassadorPanel } from '@/components/account/AmbassadorPanel'
import CoordonneesCompte from '@/components/account/CoordonneesCompte'
import DepartCagnotte from '@/components/account/DepartCagnotte'
import ReleveCagnotte from '@/components/account/ReleveCagnotte'
import SqueletteCompte from '@/components/account/SqueletteCompte'
import EspacePartenaire from '@/components/partenaires/EspacePartenaire'
import PartenairesEquipe from '@/components/partenaires/PartenairesEquipe'
import TableauDeBord, { type RaccourciCompte } from '@/components/account/TableauDeBord'
import { useCustomer } from '@/context/CustomerContext'
import { CAGNOTTE_OUVERTE } from '@/lib/fidelite/ouverture'
import { useAmbassador } from '@/hooks/useAmbassador'
import { useIsAdmin } from '@/hooks/useIsAdmin'
import { usePartenaire } from '@/hooks/usePartenaire'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'

/** Anciens onglets, devenus des sections de l'accueil du compte : les liens du site et des e-mails restent valables. */
const ANCRES: Record<string, string> = { orders: 'achats', cagnotte: 'cagnotte', referral: 'parrainage' }

/**
 * Espace client. L'adresse décide de l'écran : `?tab=addresses`, `profile`,
 * `ambassador`, `admin`, sinon l'accueil du compte (retour du navigateur compris).
 */
function AccountContent() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { customer, isLoading, isLoggedIn, logout } = useCustomer()
  const ambassadeur = useAmbassador()
  const { isAdmin } = useIsAdmin()
  const partenaire = usePartenaire()
  const tab = searchParams.get('tab') ?? ''

  // Garde d'auth côté client, source de vérité unique : le jeton vit en
  // localStorage (useCustomer). On ne redirige qu'une fois l'état connu, et
  // ?redirect ramène à la même section après la connexion.
  useEffect(() => {
    if (isLoading || isLoggedIn) return
    const qs = searchParams.toString()
    router.replace(`/login?redirect=${encodeURIComponent(qs ? `${pathname}?${qs}` : pathname)}`)
  }, [isLoading, isLoggedIn, router, pathname, searchParams])

  if (isLoading || !customer) return <SqueletteCompte />

  const estAmbassadeur = ambassadeur.kind === 'ambassador'
  const sousPage =
    tab === 'addresses' ? (
      <AdressesCompte customer={customer} />
    ) : tab === 'profile' ? (
      <CoordonneesCompte customer={customer} />
    ) : tab === 'ambassador' && estAmbassadeur ? (
      <AmbassadorPanel />
    ) : tab === 'partenaire' && PARTENAIRES_OUVERTS ? (
      <EspacePartenaire {...partenaire} />
    ) : tab === 'admin' && isAdmin ? (
      <>
        {PARTENAIRES_OUVERTS && <PartenairesEquipe />}
        {CAGNOTTE_OUVERTE && (
          <>
            <ReleveCagnotte />
            <DepartCagnotte />
          </>
        )}
        {/* Programme ouvert : plus de code à −10 % créé par erreur. Les anciennes données restent en base. */}
        {!PARTENAIRES_OUVERTS && <AdminAmbassadorsPanel />}
      </>
    ) : null

  if (sousPage) {
    return (
      <div className="mx-auto max-w-[920px] px-4 pb-[clamp(44px,5vw,76px)] pt-5 sm:px-6">
        <Link href="/account" className="mb-3 inline-flex min-h-[44px] items-center gap-2 underline-offset-[3px] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Mon compte
        </Link>
        {sousPage}
      </div>
    )
  }

  const { etat = 'aucun' } = partenaire.espace ?? {}
  const raccourcis: RaccourciCompte[] = [
    ...(etat !== 'aucun' ? [{ label: 'Espace partenaire', detail: etat === 'accord' ? 'Ton accord à accepter' : 'Ton code, ton taux et tes ventes', href: '/account?tab=partenaire' }] : []),
    { label: 'Mes coordonnées', detail: customer.email, href: '/account?tab=profile' },
    { label: 'Mes adresses', detail: 'Livraison et facturation', href: '/account?tab=addresses' },
    ...(estAmbassadeur ? [{ label: 'Espace ambassadeur', detail: 'Ton code et tes gains', href: '/account?tab=ambassador' }] : []),
    ...(isAdmin ? [{ label: PARTENAIRES_OUVERTS ? 'Partenaires et cagnotte' : 'Gérer les ambassadeurs', detail: "Réservé à l'équipe", href: '/account?tab=admin' }] : []),
  ]
  return (
    <TableauDeBord
      customer={customer}
      ancre={ANCRES[tab] ?? null}
      raccourcis={raccourcis}
      parrainage={etat !== 'actif' && etat !== 'pause'}
      onDeconnexion={async () => {
        await logout()
        router.push('/')
      }}
    />
  )
}

export default function AccountPage() {
  return (
    <Suspense fallback={<SqueletteCompte />}>
      <AccountContent />
    </Suspense>
  )
}
