// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('next/dynamic', () => ({
  default: () => ({ id, onChange }: { id: string; onChange: (v: string, ok: boolean) => void }) => <input id={id} onChange={(e) => onChange(e.target.value, true)} />,
}))
import AjouterAchat from './AjouterAchat'

const envoi = vi.fn()
const repondre = (corps: object, status = 200) => envoi.mockResolvedValue(new Response(JSON.stringify(corps), { status }))
const texte = () => document.body.textContent!.replace(/\s/g, ' ')
function remplir(email: string) {
  render(<AjouterAchat ouverte />)
  for (const [champ, v] of [['Ton prénom', 'Ana'], ['Ton mobile', '+33639980001'], [/^Ton e-mail/, email], ['Le montant que tu viens de payer', '34,90']] as const) {
    fireEvent.change(screen.getByLabelText(champ), { target: { value: v } })
  }
  fireEvent.click(screen.getByRole('button', { name: 'Ajouter à ma cagnotte' }))
}

beforeEach(() => {
  envoi.mockReset()
  vi.stubGlobal('fetch', envoi)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('avec un e-mail : envoyé, puis la marche à suivre pour la voir en ligne', async () => {
  repondre({ gainCents: 104, bonusCents: 300, vente: '#2434' })
  remplir(' ana@exemple.fr ')
  await waitFor(() => expect(texte()).toContain('+4,04 €'))
  expect(JSON.parse(envoi.mock.calls[0][1].body)).toEqual({ prenom: 'Ana', mobile: '+33639980001', montant: '34,90', email: 'ana@exemple.fr' })
  expect(texte()).toContain('Vente #2434, ajoutée au 06 39 98 00 01.')
  expect(texte()).toContain('connecte-toi avec ana@exemple.fr, puis entre ce même mobile.')
  expect(screen.getByRole('link', { name: 'Me connecter' }).getAttribute('href')).toBe('/account')
})

it('sans e-mail : rien de plus ; mal écrit : rien n’est envoyé', async () => {
  remplir('ana@')
  expect(texte()).toContain('Cet e-mail ne passe pas.')
  expect(envoi).not.toHaveBeenCalled()
  cleanup()
  repondre({ gainCents: 104, bonusCents: 0, vente: '#2434' })
  remplir('')
  await waitFor(() => expect(texte()).toContain('Vente #2434'))
  expect(screen.queryByRole('link', { name: 'Me connecter' })).toBeNull()
})

it('limite atteinte : dite, avec le comptoir', async () => {
  repondre({ error: 'limite' }, 409)
  remplir('')
  await waitFor(() => expect(texte()).toContain('Limite atteinte sur cette page : un achat par jour, 3 achats en 30 jours. Donne ton numéro au comptoir'))
})
