// Programme éteint : ni page, ni route, ni e-mail. À retirer le jour de l'ouverture.
import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/loyalty/session', () => ({ resolveLoyaltyForSession: () => { throw new Error('session lue') } }))
vi.mock('@/lib/loyalty/supabase-admin', () => ({ getLoyaltyAdminClient: () => { throw new Error('base lue') } }))
vi.mock('@/lib/loyalty/admin', () => ({ requireAdmin: async () => ({ ok: true, email: 'equipe@exemple.invalid' }) }))
import sitemap from '@/app/sitemap'
import * as admin from '@/app/api/loyalty/admin/partenaires/route'
import { PARTENAIRES_OUVERTS } from '@/lib/partenaires/ouverture'
import { codePret, envoyer } from '@/lib/partenaires/emails'
import * as demande from './demande/route'
import * as moi from './moi/route'

vi.mock('@/lib/shopify', () => ({ getSitemapProducts: async () => [] }))
const req = (methode = 'GET') => new NextRequest('http://x/', { method: methode, ...(methode === 'POST' ? { body: '{}' } : {}) })

describe('programme partenaires éteint', () => {
  it('interrupteur fermé', () => expect(PARTENAIRES_OUVERTS).toBe(false))
  it('toutes les routes répondent 404 sans rien lire', async () => {
    const reponses = [await demande.POST(req('POST')), await moi.GET(), await moi.POST(req('POST')), await admin.GET(req()), await admin.POST(req('POST'))]
    expect(reponses.map((r) => r.status)).toEqual([404, 404, 404, 404, 404])
  })
  it('aucun e-mail, même en production', async () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    expect(await envoyer(codePret({ prenom: 'T', email: 't@exemple.invalid', code: 'T' }))).toBe(false)
    vi.unstubAllEnvs()
  })
  it('absent du plan du site', async () => expect(JSON.stringify(await sitemap())).not.toContain('partenaires'))
})
