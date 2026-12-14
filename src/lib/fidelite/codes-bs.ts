/**
 * Fin des anciens codes de parrainage BS- (décision du 14/12/2026).
 *
 * Jusqu'au 31/03/2027, un filleul qui utilise l'ancien code BS- de son
 * parrain garde l'avantage de l'époque : remise Shopify de 10 € dès 60 €. Ces
 * codes ont été créés sans date de fin (lib/shopify/loyalty-discounts.ts). Au
 * lancement de la carte, on leur pose une date de fin : le 31/03/2027 à
 * 23 h 59 min 59 s, heure de Paris. Le code reste ensuite le code parrain
 * affiché sur la carte ; le filleul le donne à l'inscription.
 *
 * Ici : la requête de lecture, le tri des codes et les mutations à exécuter,
 * en fonctions pures. Rien n'écrit dans Shopify : le script
 * scripts/fidelite-fin-codes-bs.ts lit les codes et écrit les mutations dans
 * des fichiers, exécutées au lancement après l'accord de Gestion et de
 * l'utilisateur, en journée.
 */

/** 31/03/2027 à 23:59:59 à Paris (heure d'été depuis le 28/03, UTC+2). */
export const FIN_CODES_BS = '2027-03-31T21:59:59Z'

/** Remises « Parrainage BS-XXXXX » créées par createReferralDiscountCode. */
const TITRE_PARRAINAGE = /^Parrainage BS-[A-Z0-9]{5}\b/
const CODE_BS = /^BS-[A-Z0-9]{5}$/

/**
 * Lecture de toutes les remises à code (paginée), pour repérer aussi un code
 * BS- modifié à la main. Les titres
 * contiennent l'e-mail du parrain : le script ne les affiche ni ne les écrit.
 */
export const REQUETE_CODES_REMISE = /* GraphQL */ `
  query CodesParrainageBs($after: String) {
    discountNodes(first: 100, after: $after, query: "method:code", sortKey: ID) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        id
        discount {
          __typename
          ... on DiscountCodeBasic {
            title
            status
            endsAt
            codes(first: 2) {
              nodes {
                code
              }
            }
            customerGets {
              value {
                __typename
                ... on DiscountAmount {
                  amount {
                    amount
                  }
                }
              }
            }
            minimumRequirement {
              __typename
              ... on DiscountMinimumSubtotal {
                greaterThanOrEqualToSubtotal {
                  amount
                }
              }
            }
          }
        }
      }
    }
  }
`

export type NoeudRemise = {
  id: string
  discount: {
    __typename: string
    title?: string
    status?: string
    endsAt?: string | null
    codes?: { nodes: Array<{ code: string }> }
    customerGets?: { value?: { __typename?: string; amount?: { amount: string } } | null } | null
    minimumRequirement?: { __typename?: string; greaterThanOrEqualToSubtotal?: { amount: string } } | null
  } | null
}

export type CodeBs = {
  id: string
  code: string
  status: string
  endsAt: string | null
  /** Écart avec la remise d'origine (10 € dès 60 €), à regarder avant d'exécuter. */
  anomalie: string | null
}

export type PlanFinCodesBs = {
  /** Codes à mettre à jour (sans date de fin, ou une autre date). */
  aMettreAJour: CodeBs[]
  /** Codes qui ont déjà la bonne date de fin. */
  dejaAJour: CodeBs[]
  /** Codes en BS- non reconnus comme remise de parrainage : laissés de côté. */
  aRegarder: Array<{ id: string; codes: string[] }>
}

const GID_REMISE = /^gid:\/\/shopify\/(?:DiscountNode|DiscountCodeNode)\/(\d+)$/

/**
 * discountNodes rend des DiscountNode/N ; la mutation attend le
 * DiscountCodeNode/N de même numéro (celui que stocke
 * loyalty_customers.shopify_referral_discount_id).
 */
export function gidRemiseACode(id: string): string | null {
  const m = GID_REMISE.exec(id ?? '')
  return m ? `gid://shopify/DiscountCodeNode/${m[1]}` : null
}

function memeInstant(a: string | null | undefined, b: string): boolean {
  if (!a) return false
  const t = Date.parse(a)
  return Number.isFinite(t) && t === Date.parse(b)
}

/** Code de parrainage BS- (remise à code de base), ou null. */
export function codeParrainageBs(noeud: NoeudRemise): CodeBs | null {
  const d = noeud?.discount
  if (!d || d.__typename !== 'DiscountCodeBasic') return null
  if (!TITRE_PARRAINAGE.test(d.title ?? '')) return null
  const codes = (d.codes?.nodes ?? []).map((c) => c.code)
  if (codes.length !== 1 || !CODE_BS.test(codes[0])) return null
  const id = gidRemiseACode(noeud.id)
  if (!id) return null

  const ecarts: string[] = []
  const montant = d.customerGets?.value?.__typename === 'DiscountAmount' ? Number(d.customerGets.value.amount?.amount) : NaN
  if (montant !== 10) ecarts.push('remise différente de 10 €')
  const minimum =
    d.minimumRequirement?.__typename === 'DiscountMinimumSubtotal'
      ? Number(d.minimumRequirement.greaterThanOrEqualToSubtotal?.amount)
      : NaN
  if (minimum !== 60) ecarts.push('minimum différent de 60 €')

  return {
    id,
    code: codes[0],
    status: d.status ?? '',
    endsAt: d.endsAt ?? null,
    anomalie: ecarts.length > 0 ? ecarts.join(', ') : null,
  }
}

/** Trie les remises lues : codes BS- à mettre à jour, et ceux déjà à jour. */
export function planFinCodesBs(noeuds: NoeudRemise[]): PlanFinCodesBs {
  const plan: PlanFinCodesBs = { aMettreAJour: [], dejaAJour: [], aRegarder: [] }
  const vus = new Set<string>()
  for (const n of noeuds) {
    const c = codeParrainageBs(n)
    if (!c) {
      const codes = (n?.discount?.codes?.nodes ?? []).map((x) => x.code)
      if (codes.some((x) => /^BS-/i.test(x))) plan.aRegarder.push({ id: n.id, codes })
      continue
    }
    if (vus.has(c.id)) continue
    vus.add(c.id)
    if (memeInstant(c.endsAt, FIN_CODES_BS)) plan.dejaAJour.push(c)
    else plan.aMettreAJour.push(c)
  }
  return plan
}

/**
 * Mutations à exécuter, par lots (alias c0, c1… dans un même document). Seule
 * la date de fin change : montant, minimum et cumul restent ceux d'origine.
 */
export function mutationsFinCodesBs(codes: CodeBs[], taille = 25): string[] {
  if (!Number.isInteger(taille) || taille < 1) throw new Error('taille de lot invalide')
  const documents: string[] = []
  for (let i = 0; i < codes.length; i += taille) {
    const lot = codes.slice(i, i + taille)
    const champs = lot.map((c, j) => {
      if (!/^gid:\/\/shopify\/DiscountCodeNode\/\d+$/.test(c.id)) throw new Error(`Identifiant de remise inattendu : ${c.id}`)
      return [
        `  c${j}: discountCodeBasicUpdate(id: "${c.id}", basicCodeDiscount: { endsAt: "${FIN_CODES_BS}" }) {`,
        `    codeDiscountNode { id codeDiscount { ... on DiscountCodeBasic { endsAt } } }`,
        `    userErrors { field message code }`,
        `  }`,
      ].join('\n')
    })
    documents.push(`# ${lot.map((c) => c.code).join(', ')}\nmutation FinCodesBs {\n${champs.join('\n')}\n}\n`)
  }
  return documents
}
