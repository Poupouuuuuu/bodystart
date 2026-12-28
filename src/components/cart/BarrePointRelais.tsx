import { Package } from 'lucide-react'
import Image from '@/components/ui/Image'
import type { Barre } from '@/lib/livraison-panier'
import { PRIX_RELAIS } from '@/lib/shipping'
import { formatPrice } from '@/lib/utils'

/** Une barre coûte moins que le point relais, et le rend gratuit (lib/livraison-panier, barreUtile). */
export default function BarrePointRelais({ barre, enAjout, onAjouter }: { barre: Barre; enAjout: boolean; onAjouter: () => void }) {
  return (
    <section aria-labelledby="barre-relais" className="mt-4 grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 rounded-carte bg-sage px-3 py-3">
      <span aria-hidden="true" className="relative grid h-[52px] place-items-center overflow-hidden rounded-bouton bg-white">
        {barre.image ? <Image src={barre.image} alt="" fill className="object-contain p-1" sizes="44px" /> : <Package className="h-5 w-5 text-ink/25" />}
      </span>
      <div className="min-w-0 leading-snug">
        <h3 id="barre-relais" className="font-sans text-[15px] font-[650]">
          Ajoute une barre{'\u00a0'}: point relais offert
        </h3>
        <p className="mt-0.5 text-[14px] text-ink-mute">
          {barre.nom} {barre.parfum}, {formatPrice({ amount: barre.price, currencyCode: barre.currency })} au lieu de {PRIX_RELAIS} de livraison.
        </p>
      </div>
      <button
        type="button"
        onClick={onAjouter}
        disabled={enAjout}
        aria-label={`Ajouter une ${barre.nom} ${barre.parfum} au panier`}
        className="survol-achat min-h-[44px] rounded-bouton bg-achat px-3.5 text-[14.5px] font-semibold text-white disabled:opacity-50"
      >
        {enAjout ? 'Ajout…' : 'Ajouter'}
      </button>
    </section>
  )
}
