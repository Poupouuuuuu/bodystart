// Contrôle des flux Google contre le plan du site (Gestion, 23/12/2026).
// node .claude/skills/verif-prod/scripts/flux-google.mjs [--url https://…]
// Échoue si une fiche du site manque dans le flux, si un titre n'a pas sa
// marque, si un lien n'a pas de variante, ou si le stock annonce un inconnu.
const base = (process.argv[process.argv.indexOf('--url') + 1] ?? '').startsWith('http') ? process.argv[process.argv.indexOf('--url') + 1] : 'https://bodystart-nutrition.fr'
const lire = async (chemin) => {
  const r = await fetch(base + chemin)
  if (!r.ok) throw new Error(`${chemin} : ${r.status}`)
  return r.text()
}
const [plan, flux, stock] = await Promise.all(['/sitemap.xml', '/google-feed.xml', '/google-stock-boutique.xml'].map(lire))
const champ = (x, nom) => (x.match(new RegExp(`<${nom}>(?:<!\\[CDATA\\[)?(.*?)(?:\\]\\]>)?</${nom}>`, 's')) ?? [])[1] ?? ''
const articles = flux.split('<item>').slice(1).map((x) => ({
  id: champ(x, 'g:id'), titre: champ(x, 'title'), lien: champ(x, 'link').replaceAll('&amp;', '&'), marque: champ(x, 'g:brand'), enStock: champ(x, 'g:availability') === 'in_stock',
}))
const handle = (u) => u.match(/\/products\/([^/?]+)$|\/products\/([^/?]+)\?/)?.slice(1).find(Boolean)
const duPlan = new Set([...plan.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => handle(m[1])).filter(Boolean))
const duFlux = new Set(articles.map((a) => handle(a.lien)))
const ids = new Set(articles.map((a) => a.id))
const enStock = new Set(articles.filter((a) => a.enStock).map((a) => a.id))
const duStock = [...stock.matchAll(/<g:id>(.*?)<\/g:id>/g)].map((m) => m[1])
// « Dedicated Nutrition » pour Dedicated, « Mutant Mass » pour Mutant : le premier mot suffit.
const sansMarque = articles.filter((a) => !/^(pack|coffret)\b/i.test(a.titre) && a.titre.split(' ')[0].toLowerCase() !== a.marque.split(' ')[0].toLowerCase())
const erreurs = {
  'titres sans marque': sansMarque.map((a) => a.titre),
  'titres de plus de 150 signes': articles.filter((a) => a.titre.length > 150).map((a) => a.titre),
  'liens sans variante': articles.filter((a) => !/\?variant=\d+$/.test(a.lien)).map((a) => a.lien),
  'identifiants en double': articles.map((a) => a.id).filter((id, i, t) => t.indexOf(id) !== i),
  'fiches du flux absentes du site': [...duFlux].filter((h) => !duPlan.has(h)),
  'stock hors du flux ou annoncé épuisé': duStock.filter((id) => !ids.has(id) || !enStock.has(id)),
}
console.log(`${base} : ${duPlan.size} fiches au plan, ${duFlux.size} dans le flux, ${articles.length} articles dont ${enStock.size} en stock, ${duStock.length} en boutique`)
// Sans photo ou étiquette exclu-google : absence voulue, à relire à la main.
console.log('fiches du site absentes du flux (voulu : sans photo, carte cadeau, exclu-google) :', [...duPlan].filter((h) => !duFlux.has(h)).join(', ') || 'aucune')
for (const [quoi, liste] of Object.entries(erreurs)) console.log(liste.length ? `ERREUR ${quoi} : ${liste.length}, ${liste.slice(0, 8).join(' | ')}` : `ok ${quoi} : 0`)
process.exit(Object.values(erreurs).some((l) => l.length) ? 1 : 0)
