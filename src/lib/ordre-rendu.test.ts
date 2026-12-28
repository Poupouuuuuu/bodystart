import { describe, expect, it, vi } from 'vitest'

// Dans un rendu, le cache de React rend la même file à toutes les lectures.
vi.mock('react', () => ({ cache: <T,>(f: () => T) => { let v: { f: T } | null = null; return () => (v ??= { f: f() }).f } }))
vi.mock('next/cache', () => ({ unstable_cache: <F,>(f: F) => f }))
import { cacheOrdonne, creerFile, enOrdre, PATIENCE_MS } from './ordre-rendu'
import { porteOrdre } from './ordre-rendu-porte'

const apres = <T,>(ms: number, v: T) => () => new Promise<T>((r) => setTimeout(r, ms, v))

describe('réponses livrées dans l’ordre des demandes', () => {
  it('la plus rapide n’arrive pas avant celles demandées plus tôt ; toutes partent ensemble', async () => {
    const lire = creerFile()
    const parties: string[] = [], arrivees: string[] = []
    const demande = (nom: string, ms: number) => lire(() => (parties.push(nom), apres(ms, nom)())).then((v) => arrivees.push(v))
    const tout = Promise.all([demande('en-tête', 40), demande('page', 5), demande('titre', 20)])
    expect(parties).toEqual(['en-tête', 'page', 'titre'])
    await tout
    expect(arrivees).toEqual(['en-tête', 'page', 'titre'])
  })

  it('ce qu’une réponse déclenche passe avant la réponse suivante', async () => {
    const lire = creerFile()
    const suite: string[] = []
    await Promise.all([
      lire(apres(15, 1)).then(async () => {
        for (let i = 0; i < 20; i++) await Promise.resolve()
        suite.push('suite de la 1re')
      }),
      lire(apres(1, 2)).then(() => suite.push('2e')),
    ])
    expect(suite).toEqual(['suite de la 1re', '2e'])
  })

  it('une erreur arrive à celui qui a demandé, à son tour, et ne bloque pas les autres', async () => {
    const lire = creerFile()
    const [a, b, c] = await Promise.allSettled([lire(apres(10, 'a')), lire(async () => Promise.reject(new Error('panne'))), lire(apres(1, 'c'))])
    expect([a, c]).toMatchObject([{ value: 'a' }, { value: 'c' }])
    expect(b).toMatchObject({ status: 'rejected', reason: { message: 'panne' } })
  })

  it('une lecture qui ne répond pas ne retient pas la page plus de quelques secondes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const lire = creerFile()
    void lire(() => new Promise(() => {}))
    const suivante = lire(async () => 'là')
    await vi.advanceTimersByTimeAsync(PATIENCE_MS + 1)
    vi.useRealTimers()
    await expect(suivante).resolves.toBe('là')
  })

  it('une lecture à l’intérieur d’une autre ne s’attend pas elle-même', async () => {
    const reglages = cacheOrdonne(async (cle: string) => `${cle} : ${await enOrdre(apres(3, 'lu'))}`, ['reglages'])
    await expect(Promise.all([reglages('saison'), enOrdre(apres(1, 'fiche'))])).resolves.toEqual(['saison : lu', 'fiche'])
  })

  it('le client Shopify passe par cette file', () => {
    expect(porteOrdre().enOrdre).toBe(enOrdre)
  })
})
