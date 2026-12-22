import type { Metadata } from 'next'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import Image from '@/components/ui/Image'
import { CONNEXION_PAR_CODE } from '@/lib/connexion-code/config'
import { COOKIE_LIEN_COMPTE, lireLienCompte } from '@/lib/lien-compte'
import { MESSAGES_COMPTE } from '@/lib/erreurs-compte'
import FormulaireNouveauMotDePasse from './FormulaireNouveauMotDePasse'

// Choisir un mot de passe depuis l'e-mail « Réinitialisation du mot de
// passe » ou « Invitation au compte client » (lib/lien-compte). Le lien
// arrive par /reset-password/lien, qui le range dans un cookie httpOnly :
// rien de secret dans l'adresse de cette page.

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Choisir un mot de passe',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function ResetPasswordPage() {
  if (CONNEXION_PAR_CODE) redirect('/login')
  const lien = lireLienCompte((await cookies()).get(COOKIE_LIEN_COMPTE)?.value)
  const activation = lien?.type === 'activate'

  return (
    <div className="flex min-h-[calc(100vh-160px)] items-center justify-center bg-canvas px-4 py-16 text-ink">
      <div className="w-full max-w-md">
        <div className="mb-10 text-center">
          <Link href="/" className="mb-6 inline-flex min-h-[44px] items-center gap-2">
            <Image
              src="/assets/logos/logo-v2-horizontal.png"
              alt="BodyStart Nutrition"
              width={155}
              height={50}
              className="h-10 w-auto"
            />
          </Link>
          <h1 className="mb-3 text-[34px] text-spruce md:text-[42px]">
            {activation ? 'Active ton compte' : 'Nouveau mot de passe'}
          </h1>
          <p className="text-[15px] font-medium text-ink-mute">
            {lien
              ? activation
                ? 'Choisis ton mot de passe, on te connecte juste après.'
                : 'Choisis ton nouveau mot de passe, on te connecte juste après.'
              : 'Ce lien ne peut plus servir.'}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-8 shadow-card md:p-10">
          {lien ? (
            <FormulaireNouveauMotDePasse activation={activation} />
          ) : (
            <div className="text-center">
              <p className="mb-8 text-[15px] font-medium text-ink">{MESSAGES_COMPTE.lienExpire}</p>
              <Link href="/forgot-password" className="btn-primary press w-full">
                Recevoir un nouveau lien
              </Link>
            </div>
          )}
        </div>

        <div className="mt-8 text-center">
          <Link
            href="/login"
            className="group inline-flex min-h-[44px] items-center gap-2 text-[14px] font-medium text-ink-mute transition-colors hover:text-spruce"
          >
            <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
            Retour à la connexion
          </Link>
        </div>
      </div>
    </div>
  )
}
