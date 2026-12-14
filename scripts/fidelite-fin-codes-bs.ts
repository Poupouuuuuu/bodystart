/**
 * Prépare la fin des anciens codes de parrainage BS- (31/03/2027 à 23 h 59,
 * heure de Paris), décision du 14/12/2026. N'écrit RIEN dans Shopify.
 *
 * À lancer le jour du lancement de la carte, en journée, juste avant
 * l'exécution, pour couvrir aussi les codes créés d'ici là :
 *
 *   npx vite-node scripts/fidelite-fin-codes-bs.ts -- --emit DOSSIER
 *
 * Lecture des remises avec le jeton Admin du site (.env.local :
 * NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN, SHOPIFY_ADMIN_API_ACCESS_TOKEN), ou depuis
 * un export JSON (--depuis FICHIER : tableau de nœuds discountNodes, ou de
 * réponses { discountNodes: { nodes } }).
 *
 * Écrit dans DOSSIER :
 *   - plan.json : codes à mettre à jour, déjà à jour, à regarder (identifiants
 *     et codes seulement, jamais les titres, qui contiennent l'e-mail du parrain) ;
 *   - fin-codes-bs-NN.graphql : mutations à exécuter (connecteur Shopify ou
 *     outil d'administration), seulement la date de fin.
 *
 * Exécution : après l'accord de Gestion et de l'utilisateur, jamais la nuit.
 * Faire d'abord un seul code (--lot 1, premier fichier), vérifier dans l'admin
 * Shopify, puis le reste. Relancer ensuite le script : « à mettre à jour »
 * doit valoir 0.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  FIN_CODES_BS,
  mutationsFinCodesBs,
  planFinCodesBs,
  REQUETE_CODES_REMISE,
  type NoeudRemise,
} from '../src/lib/fidelite/codes-bs'

function option(nom: string): string | null {
  const i = process.argv.indexOf(nom)
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null
}

/** Complète process.env depuis .env.local sans rien afficher. */
function chargerEnvLocal(): void {
  if (!existsSync('.env.local')) return
  for (const ligne of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(ligne)
    if (!m || process.env[m[1]] !== undefined) continue
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
}

type Page = { discountNodes: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: NoeudRemise[] } }

async function lireDepuisShopify(): Promise<NoeudRemise[]> {
  chargerEnvLocal()
  const domaine = process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN
  const jeton = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN
  if (!domaine || !jeton) throw new Error('NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN ou SHOPIFY_ADMIN_API_ACCESS_TOKEN absent')
  // Import après le chargement de .env.local (le client lit l'environnement au chargement).
  const { SHOPIFY_API_VERSION } = await import('../src/lib/shopify/client')
  const url = `https://${domaine}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`
  const noeuds: NoeudRemise[] = []
  let after: string | null = null
  for (let page = 0; page < 200; page++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': jeton },
      body: JSON.stringify({ query: REQUETE_CODES_REMISE, variables: { after } }),
    })
    const corps = (await res.json()) as { data?: Page; errors?: Array<{ message: string }> }
    if (!res.ok || corps.errors?.length || !corps.data) {
      throw new Error(`Shopify ${res.status} : ${(corps.errors ?? []).map((e) => e.message).join(' | ') || 'réponse sans données'}`)
    }
    noeuds.push(...corps.data.discountNodes.nodes)
    if (!corps.data.discountNodes.pageInfo.hasNextPage) return noeuds
    after = corps.data.discountNodes.pageInfo.endCursor
  }
  throw new Error('Plus de 200 pages de remises : arrêt par prudence')
}

function lireDepuisFichier(chemin: string): NoeudRemise[] {
  const brut = JSON.parse(readFileSync(chemin, 'utf8')) as unknown
  const liste = Array.isArray(brut) ? brut : [brut]
  return liste.flatMap((x) => {
    const page = x as Partial<Page> & Partial<NoeudRemise>
    return page.discountNodes ? page.discountNodes.nodes : [x as NoeudRemise]
  })
}

async function main(): Promise<void> {
  const dossier = option('--emit')
  const depuis = option('--depuis')
  const lot = Number(option('--lot') ?? 25)

  const noeuds = depuis ? lireDepuisFichier(depuis) : await lireDepuisShopify()
  const plan = planFinCodesBs(noeuds)

  console.log(`Remises à code lues : ${noeuds.length}`)
  console.log(`Codes BS- à mettre à jour (fin au ${FIN_CODES_BS}) : ${plan.aMettreAJour.length}`)
  console.log(`Codes BS- déjà à jour : ${plan.dejaAJour.length}`)
  for (const c of plan.aMettreAJour.filter((x) => x.anomalie)) console.log(`  À vérifier : ${c.code} (${c.anomalie})`)
  for (const r of plan.aRegarder) console.log(`  Non reconnu, laissé de côté : ${r.codes.join(', ')} (${r.id})`)

  if (!dossier) {
    console.log('\nPlan seulement. Ajouter --emit DOSSIER pour écrire plan.json et les mutations.')
    return
  }
  mkdirSync(dossier, { recursive: true })
  writeFileSync(join(dossier, 'plan.json'), JSON.stringify({ fin: FIN_CODES_BS, ...plan }, null, 2))
  const documents = mutationsFinCodesBs(plan.aMettreAJour, lot)
  documents.forEach((doc, i) => writeFileSync(join(dossier, `fin-codes-bs-${String(i + 1).padStart(2, '0')}.graphql`), doc))
  console.log(`\nÉcrit : ${join(dossier, 'plan.json')} et ${documents.length} fichier(s) de mutations. Rien n'a été exécuté.`)
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
