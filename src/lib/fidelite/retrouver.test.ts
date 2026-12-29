import { beforeEach, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ cagnotte: vi.fn(), preuve: vi.fn(), ecrit: vi.fn(), parCode: true, erreur: null as object | null }))
vi.mock('@/lib/connexion-code/config', () => ({
  get CONNEXION_PAR_CODE() {
    return m.parCode
  },
}))
vi.mock('./fiches', () => ({ cagnotteParTelephone: m.cagnotte }))
vi.mock('./ouverture-caisse', () => ({ preuveOuverture: m.preuve, oublierOuverture: vi.fn() }))
vi.mock('./moteur', () => ({ adherer: vi.fn() }))
vi.mock('./bons', () => ({ synchroniserBons: vi.fn(), synchroniserDiamant: vi.fn() }))
vi.mock('./avant-activation', () => ({ rattraperSansBloquer: async () => 0 }))
import { retrouverParEmail } from './retrouver'

const base = { from: () => ({ update: (o: object) => ({ eq: async () => (m.ecrit(o), { error: m.erreur }) }) }) } as never
const FICHE = 'gid://shopify/Customer/42'
const ANA = { id: 'gid://shopify/Customer/9', email: 'a@exemple.fr', firstName: 'Ana' }
const ouverte = (o: object = {}) => ({ id: 'c', phone: '+33639980001', email: null, first_name: 'Ana', shopify_customer_id: FICHE, shopify_caisse_id: null, ...o })
const retrouver = (compte = ANA) => retrouverParEmail(base, compte, '+33639980001')

beforeEach(() => {
  for (const f of [m.cagnotte, m.preuve, m.ecrit]) f.mockReset()
  Object.assign(m, { parCode: true, erreur: null })
  m.cagnotte.mockResolvedValue(ouverte())
  m.preuve.mockResolvedValue(true)
})

it('e-mail de l’ouverture : reliée, la fiche de caisse compte encore', async () => {
  expect(await retrouver()).toBe(0)
  expect(m.preuve).toHaveBeenCalledWith('c', { email: 'a@exemple.fr' })
  expect(m.ecrit).toHaveBeenCalledWith({ shopify_customer_id: ANA.id, shopify_caisse_id: FICHE, email: 'a@exemple.fr', first_name: 'Ana', bon_max_cents: -1 })
  // Même fiche notée aussi par la liaison de nuit.
  m.cagnotte.mockResolvedValue(ouverte({ shopify_caisse_id: FICHE }))
  expect(await retrouver()).toBe(0)
})

it.each([
  ['connexion par mot de passe, qui ne prouve pas l’e-mail', () => (m.parCode = false)],
  ['mobile inconnu', () => m.cagnotte.mockResolvedValue(null)],
  ['autre e-mail que celui de l’ouverture', () => m.preuve.mockResolvedValue(false)],
  ['déjà reliée à un compte', () => m.cagnotte.mockResolvedValue(ouverte({ shopify_customer_id: 'gid://shopify/Customer/5', shopify_caisse_id: FICHE }))],
  ['e-mail d’un autre noté par la boutique', () => m.cagnotte.mockResolvedValue(ouverte({ email: 'b@exemple.fr' }))],
])('%s : rien n’est relié', async (_, prepare) => {
  prepare()
  expect(await retrouver()).toBeNull()
  expect(m.ecrit).not.toHaveBeenCalled()
})

it('compte sans e-mail, ou e-mail déjà sur une autre cagnotte : l’activation suit son cours', async () => {
  expect(await retrouver({ ...ANA, email: '' })).toBeNull()
  m.erreur = { code: '23505', message: 'unique' }
  expect(await retrouver()).toBeNull()
})
