// Image du kit avec le code écrit dans son cadre, puis enregistrée. Navigateur
// seulement ; l'image ne passe par aucun serveur.
import { CADRE, type Visuel } from './kit'

async function dessiner(v: Visuel, code: string): Promise<Blob> {
  const image = new Image()
  image.src = v.image
  await image.decode()
  const toile = document.createElement('canvas')
  toile.width = image.naturalWidth
  toile.height = image.naturalHeight
  const c = toile.getContext('2d')!
  c.drawImage(image, 0, 0)
  if (v.ligne) {
    const police = (t: number) => `800 ${t}px Archivo, Arial, sans-serif`
    await document.fonts.load(police(CADRE.taille)).catch(() => [])
    const regler = (t: number) => {
      c.font = police(t)
      // Après `font`, qui la remet à zéro : largeur condensée des titres. Ignorée par les navigateurs qui ne savent pas.
      c.fontStretch = 'condensed'
      return c.measureText(code).width
    }
    c.fillStyle = '#171614'
    const large = regler(CADRE.taille)
    if (large > CADRE.place) regler(Math.floor((CADRE.taille * CADRE.place) / large))
    c.fillText(code, CADRE.gauche, v.ligne)
  }
  return new Promise((ok, non) => toile.toBlob((b) => (b ? ok(b) : non(new Error('image vide'))), 'image/jpeg', 0.92))
}

/** Téléphone : feuille de partage (photos, Instagram). Ordinateur : téléchargement. */
export async function enregistrer(v: Visuel, code: string): Promise<void> {
  const fichier = new File([await dessiner(v, code)], `${v.nom}${v.ligne ? `-${code}` : ''}.jpg`, { type: 'image/jpeg' })
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [fichier] })) {
    try {
      return await navigator.share({ files: [fichier] })
    } catch (err) {
      if ((err as Error).name === 'AbortError') return
      // Partage refusé par le téléphone : on télécharge.
    }
  }
  const lien = document.createElement('a')
  lien.href = URL.createObjectURL(fichier)
  lien.download = fichier.name
  lien.click()
  setTimeout(() => URL.revokeObjectURL(lien.href), 10_000)
}
