import Link from 'next/link'
import { Fragment } from 'react'
import { enRayon } from '@/lib/en-rayon'
import { getProducts } from '@/lib/shopify'

const LIEN = 'font-semibold text-spruce underline underline-offset-4 decoration-spruce/30 hover:text-fresh-deep'

function Liste({ elements }: { elements: { label: string; href: string | null }[] }) {
  return elements.map(({ label, href }, i) => (
    <Fragment key={label}>
      {i > 0 && (i === elements.length - 1 ? ' et ' : ', ')}
      {href ? (
        <Link href={href} className={LIEN}>
          {label}
        </Link>
      ) : (
        label
      )}
    </Fragment>
  ))
}

/** Une phrase, calculée depuis le stock (lib/en-rayon). Shopify illisible : rien. */
export default async function EnRayon({ className }: { className?: string }) {
  const lu = await getProducts({ first: 250 })
    .then(({ nodes }) => enRayon(nodes))
    .catch(() => null)
  if (!lu) return null
  return (
    <p className={className}>
      En rayon aujourd&apos;hui&nbsp;: <Liste elements={lu.rayons} /> des marques <Liste elements={lu.marques} />.
    </p>
  )
}
