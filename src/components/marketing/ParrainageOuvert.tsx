import PageProgramme, { Chiffres } from './PageProgramme'

/** /parrainage avec la nouvelle cagnotte. Textes de Digital (22/12/2026). */
export default function ParrainageOuvert() {
  return (
    <PageProgramme
      titre="Parraine un pote : 5 € pour lui, 5 € pour toi"
      chapeau="Ton pote active sa cagnotte avec ton code. À son premier achat de 60 € ou plus, en boutique ou sur le site, vous recevez chacun 5 €."
      action={{ label: 'Voir mon code', href: '/account?tab=referral' }}
      carte={
        <Chiffres
          lignes={[
            ['5 €', 'pour ton pote, à la place des 3 € de bienvenue'],
            ['5 €', 'pour toi, à chaque nouveau pote'],
          ]}
        />
      }
      etapes={[
        { titre: 'Tu partages', texte: 'Ton code est dans ton espace client. Envoie-le comme tu veux.' },
        { titre: 'Il active sa cagnotte', texte: 'Sur son téléphone, dans son espace client, il entre ton code. À faire avant son premier achat.' },
        { titre: 'Vous gagnez 5 € chacun', texte: 'À son premier achat, dès 60 € hors frais de port, en boutique ou sur le site. Il démarre avec 5 € au lieu de 3 €.' },
      ]}
    >
      <section className="pleine-largeur">
        <h2 className="mb-5 text-[clamp(27px,3vw,42px)]">Les questions qu&apos;on nous pose</h2>
        <dl className="max-w-[70ch] divide-y divide-ligne border-y border-ligne">
          {[
            ['Combien de potes je peux parrainer ?', 'Autant que tu veux : 5 € par pote, à son premier achat.'],
            ["Quand j'utilise mes 5 € ?", "Comme le reste de ta cagnotte : en bon de 5, 10 ou 20 €, jusqu'à la moitié de ton panier."],
            ['Ça expire ?', "Comme toute la cagnotte : ce qui est gagné jusqu'au 30 novembre s'utilise avant le 31 décembre."],
            [
              'Je parrainais déjà avant le changement ?',
              'On garde notre parole. Tu continues de recevoir 5 % des achats des potes que tu as déjà parrainés, et la cagnotte gagnée avant le changement n’expire pas. Pour tes nouveaux filleuls, c’est 5 € chacun, avec les règles de la nouvelle cagnotte.',
            ],
          ].map(([q, r]) => (
            <div key={q} className="py-4">
              <dt className="font-[650]">{q}</dt>
              <dd className="mt-1 text-ink-mute">{r}</dd>
            </div>
          ))}
        </dl>
      </section>
    </PageProgramme>
  )
}
