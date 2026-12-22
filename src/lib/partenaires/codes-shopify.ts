// Code d'un partenaire dans Shopify : 5 % sur la commande, en ligne et en
// caisse. Les cadeaux des paliers restent offerts (remises produit), aucun
// autre code ni bon de cagnotte en même temps (remises de commande).
import { shopifyAdminFetch } from '@/lib/shopify/client'
import { REMISE_CLIENT } from './regles'

type Erreurs = { userErrors: { message: string; code?: string | null }[] }

export async function codeLibre(code: string): Promise<boolean> {
  const r = await shopifyAdminFetch<{ codeDiscountNodeByCode: { id: string } | null }>(
    'query CodeLibre($code: String!) { codeDiscountNodeByCode(code: $code) { id } }',
    { code }
  )
  return !r.codeDiscountNodeByCode
}

/** Crée le code. `pris` : quelqu'un l'a déjà. Le titre ne contient aucune donnée personnelle. */
export async function creerCode(code: string): Promise<{ id: string } | { pris: true }> {
  const r = await shopifyAdminFetch<{ discountCodeBasicCreate: { codeDiscountNode: { id: string } | null } & Erreurs }>(
    `mutation CodePartenaire($input: DiscountCodeBasicInput!) {
      discountCodeBasicCreate(basicCodeDiscount: $input) { codeDiscountNode { id } userErrors { message code } }
    }`,
    {
      input: {
        title: `Partenaire ${code}`,
        code,
        startsAt: new Date().toISOString(),
        context: { all: 'ALL' },
        customerGets: { value: { percentage: REMISE_CLIENT }, items: { all: true } },
        appliesOncePerCustomer: false,
        usageLimit: null,
        combinesWith: { orderDiscounts: false, productDiscounts: true, shippingDiscounts: false },
      },
    }
  )
  const { codeDiscountNode, userErrors } = r.discountCodeBasicCreate
  if (codeDiscountNode) return { id: codeDiscountNode.id }
  if (userErrors.some((e) => e.code === 'TAKEN' || /taken|unique/i.test(e.message))) return { pris: true }
  throw new Error(`[partenaires] code refusé : ${userErrors.map((e) => e.message).join(' | ') || 'réponse vide'}`)
}

/** Pause ou reprise : le code reste réservé, il ne marche plus ou remarche. */
export async function basculerCode(id: string, actif: boolean): Promise<void> {
  const nom = actif ? 'discountCodeActivate' : 'discountCodeDeactivate'
  const r = await shopifyAdminFetch<Record<string, Erreurs>>(`mutation BasculerCode($id: ID!) { ${nom}(id: $id) { userErrors { message } } }`, { id })
  if (r[nom].userErrors.length) throw new Error(`[partenaires] ${nom} : ${r[nom].userErrors[0].message}`)
}
