import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { planRetours, refAnnulation, traiterRetoursCommande, type CommandeAvecRetours } from './retours-commande'

// Ligne A : 2 × 30 € moins 6 € de remise = 54 € ; ligne B : 20 € ; carte cadeau de 50 € (exclue).
const LIGNES = [
  { id: 11, price: '30.00', quantity: 2, discount_allocations: [{ amount: '6.00' }] },
  { id: 12, price: '20.00', quantity: 1, discount_allocations: [] },
  { id: 13, price: '50.00', quantity: 1, gift_card: true },
]

function commande(extra: Partial<CommandeAvecRetours> = {}): CommandeAvecRetours {
  return { id: 6123456789, line_items: LIGNES, ...extra }
}

describe('planRetours', () => {
  it('sans id de commande : null ; sans remboursement ni annulation : aucune étape', () => {
    expect(planRetours({ line_items: LIGNES })).toBeNull()
    expect(planRetours(commande())).toEqual({ orderRef: '6123456789', produitsCents: 7400, etapes: [], sansIdentifiant: 0 })
  })

  it('remboursement partiel : prorata de la ligne après remises', () => {
    const plan = planRetours(
      commande({ refunds: [{ id: 901, created_at: '2026-12-14T10:00:00+01:00', refund_line_items: [{ line_item_id: 11, quantity: 1 }] }] })
    )
    expect(plan?.etapes).toEqual([{ refundRef: '901', produitsRembourseCumulCents: 2700 }])
  })

  it('plusieurs remboursements : triés par date (fuseaux compris), cumulés ; frais de port et carte cadeau sans effet', () => {
    const plan = planRetours(
      commande({
        refunds: [
          // Livré en premier dans le tableau mais créé après les deux autres.
          { id: 903, created_at: '2026-12-16T09:00:00+01:00', refund_line_items: [] },
          { id: 902, created_at: '2026-12-15T09:00:00+01:00', refund_line_items: [{ line_item_id: 12, quantity: 1 }, { line_item_id: 13, quantity: 1 }] },
          // 9 h 30 à UTC+2 = 7 h 30 UTC, donc avant 902 (8 h UTC).
          { id: 901, created_at: '2026-12-15T09:30:00+02:00', refund_line_items: [{ line_item_id: 11, quantity: 1 }] },
        ],
      })
    )
    expect(plan?.etapes).toEqual([
      { refundRef: '901', produitsRembourseCumulCents: 2700 },
      { refundRef: '902', produitsRembourseCumulCents: 4700 },
      { refundRef: '903', produitsRembourseCumulCents: 4700 },
    ])
  })

  it('même date : ordre des ids, comparés comme des nombres au-delà de 2^53', () => {
    const t = '2026-12-15T09:00:00Z'
    const plan = planRetours(
      commande({
        refunds: [
          { id: '10000000000000001', created_at: t, refund_line_items: [{ line_item_id: 12, quantity: 1 }] },
          { id: '9999999999999999', created_at: t, refund_line_items: [{ line_item_id: 11, quantity: 2 }] },
        ],
      })
    )
    expect(plan?.etapes.map((e) => e.refundRef)).toEqual(['9999999999999999', '10000000000000001'])
    expect(plan?.etapes.map((e) => e.produitsRembourseCumulCents)).toEqual([5400, 7400])
  })

  it('ligne absente de la commande : lue dans le remboursement ; quantité bornée à la quantité commandée', () => {
    const plan = planRetours(
      commande({
        refunds: [
          {
            id: 904,
            refund_line_items: [
              { line_item_id: 99, quantity: 1, line_item: { id: 99, price: '10.00', quantity: 2, discount_allocations: [] } },
              { line_item_id: 12, quantity: 5 },
            ],
          },
        ],
      })
    )
    expect(plan?.etapes).toEqual([{ refundRef: '904', produitsRembourseCumulCents: 3000 }])
  })

  it('arrondi sur le cumul : trois tiers font le total', () => {
    const plan = planRetours({
      id: 1,
      line_items: [{ id: 1, price: '10.00', quantity: 3, discount_allocations: [] }],
      refunds: [1, 2, 3].map((i) => ({
        id: i,
        created_at: `2026-12-1${i}T10:00:00Z`,
        refund_line_items: [{ line_item_id: 1, quantity: 1 }],
      })),
    })
    expect(plan?.etapes.map((e) => e.produitsRembourseCumulCents)).toEqual([1000, 2000, 3000])

    // 29,99 € pour 3 : 9,9966… € par unité, arrondi sur le cumul et pas par étape.
    const tiers = planRetours({
      id: 2,
      line_items: [{ id: 1, price: '10.00', quantity: 3, discount_allocations: [{ amount: '0.01' }] }],
      refunds: [1, 2, 3].map((i) => ({ id: i, created_at: `2026-12-1${i}T10:00:00Z`, refund_line_items: [{ line_item_id: 1, quantity: 1 }] })),
    })
    expect(tiers?.etapes.map((e) => e.produitsRembourseCumulCents)).toEqual([1000, 1999, 2999])
  })

  it('annulation : étape finale sur la totalité des produits ; remboursement sans id laissé de côté', () => {
    const plan = planRetours(
      commande({
        cancelled_at: '2026-12-15T12:00:00+01:00',
        refunds: [
          { id: null, refund_line_items: [{ line_item_id: 11, quantity: 2 }] },
          { id: 905, created_at: '2026-12-15T12:00:00+01:00', refund_line_items: [{ line_item_id: 12, quantity: 1 }] },
        ],
      })
    )
    expect(plan).toEqual({
      orderRef: '6123456789',
      produitsCents: 7400,
      etapes: [
        { refundRef: '905', produitsRembourseCumulCents: 2000 },
        { refundRef: refAnnulation('6123456789'), produitsRembourseCumulCents: 7400 },
      ],
      sansIdentifiant: 1,
    })
  })
})

type Rpc = { data?: unknown; error?: { message: string } | null }

const etiquettes = vi.hoisted(() => vi.fn())
const diamant = vi.hoisted(() => vi.fn())
vi.mock('./bons', () => ({ synchroniserBons: etiquettes, synchroniserDiamant: diamant }))

function fauxClient(dejaVus: string[], reponses: Rpc[] = [], erreurLecture: string | null = null) {
  const lecture = { table: '', colonne: '', valeurs: [] as string[] }
  const from = vi.fn((table: string) => {
    if (table === 'loyalty_refunds_processed') lecture.table = table
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const q: any = {}
    q.select = vi.fn(() => q)
    // Relecture des clients de la commande, pour leurs étiquettes de bons.
    if (table !== 'loyalty_refunds_processed') return { select: () => ({ eq: async () => ({ data: [{ customer_id: 'c1' }], error: null }) }) }
    q.in = vi.fn((colonne: string, valeurs: string[]) => {
      lecture.colonne = colonne
      lecture.valeurs = valeurs
      return q
    })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    q.then = (res: any, rej: any) =>
      Promise.resolve(
        erreurLecture
          ? { data: null, error: { message: erreurLecture } }
          : { data: dejaVus.map((refund_ref) => ({ refund_ref })), error: null }
      ).then(res, rej)
    return q
  })
  let i = 0
  const rpc = vi.fn(async () => {
    const r = reponses[i++] ?? {}
    return { data: r.data ?? null, error: r.error ?? null }
  })
  return { client: { from, rpc } as unknown as SupabaseClient, from, rpc, lecture }
}

const TRAITE = {
  data: { idempotent_skip: false, earn_reversed_cents: 81, debt_added_cents: 0, spend_recredited_cents: 0, balance_cents: 500, debt_cents: 0 },
}

const AVEC_RETOURS = commande({
  cancelled_at: '2026-12-16T10:00:00Z',
  refunds: [
    { id: 901, created_at: '2026-12-14T10:00:00Z', refund_line_items: [{ line_item_id: 11, quantity: 1 }] },
    { id: 902, created_at: '2026-12-15T10:00:00Z', refund_line_items: [{ line_item_id: 12, quantity: 1 }] },
  ],
})

describe('traiterRetoursCommande', () => {
  it('rien à faire : aucune lecture, aucune écriture', async () => {
    const f = fauxClient([])
    expect(await traiterRetoursCommande(f.client, { line_items: LIGNES })).toEqual({
      issue: 'sans_commande',
      orderRef: null,
      etapes: [],
      sansIdentifiant: 0,
    })
    expect(await traiterRetoursCommande(f.client, commande())).toEqual({
      issue: 'rien_a_faire',
      orderRef: '6123456789',
      etapes: [],
      sansIdentifiant: 0,
    })
    expect(f.from).not.toHaveBeenCalled()
    expect(f.rpc).not.toHaveBeenCalled()
  })

  it('webhook rejoué : tout est déjà traité, aucun appel au moteur', async () => {
    const f = fauxClient(['901', '902', 'annulation-6123456789'])
    const r = await traiterRetoursCommande(f.client, AVEC_RETOURS)
    expect(r.issue).toBe('deja_traite')
    expect(f.lecture).toEqual({
      table: 'loyalty_refunds_processed',
      colonne: 'refund_ref',
      valeurs: ['901', '902', 'annulation-6123456789'],
    })
    expect(f.rpc).not.toHaveBeenCalled()
  })

  it('seules les étapes nouvelles partent, dans l’ordre, avec la part cumulée', async () => {
    const f = fauxClient(['901'], [TRAITE, TRAITE])
    const r = await traiterRetoursCommande(f.client, AVEC_RETOURS)
    expect(r.issue).toBe('traite')
    expect(r.etapes.map((e) => e.refundRef)).toEqual(['902', 'annulation-6123456789'])
    expect(f.rpc.mock.calls).toEqual([
      ['fidelite_retour_cumul', { p_refund_ref: '902', p_order_ref: '6123456789', p_refunded_products_cents: 4700, p_order_products_cents: 7400 }],
      [
        'fidelite_retour_cumul',
        { p_refund_ref: 'annulation-6123456789', p_order_ref: '6123456789', p_refunded_products_cents: 7400, p_order_products_cents: 7400 },
      ],
    ])
    expect(etiquettes).toHaveBeenCalledWith(f.client, ['c1', 'c1'])
    expect(r.etapes[0].resultat).toEqual({
      traite: true,
      gainRetireCents: 81,
      detteAjouteeCents: 0,
      cagnotteRecrediteeCents: 0,
      soldeCents: 500,
      detteCents: 0,
    })
  })

  it('commande jamais créditée (annulée avant paiement, client sans carte) : arrêt au 1er appel', async () => {
    const f = fauxClient([], [{ data: { idempotent_skip: false, reason: 'unknown_order' } }])
    const r = await traiterRetoursCommande(f.client, AVEC_RETOURS)
    expect(r).toEqual({ issue: 'commande_inconnue', orderRef: '6123456789', etapes: [], sansIdentifiant: 0 })
    expect(f.rpc).toHaveBeenCalledTimes(1)
  })

  it('lecture impossible ou erreur du moteur : exception (Shopify réessaiera)', async () => {
    const lecture = fauxClient([], [], 'timeout')
    await expect(traiterRetoursCommande(lecture.client, AVEC_RETOURS)).rejects.toThrow('timeout')
    expect(lecture.rpc).not.toHaveBeenCalled()

    const moteur = fauxClient([], [{ error: { message: 'boom' } }])
    await expect(traiterRetoursCommande(moteur.client, AVEC_RETOURS)).rejects.toThrow('boom')
  })
})
