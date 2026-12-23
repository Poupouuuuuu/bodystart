import { describe, expect, it } from 'vitest'
import { estPack, marqueAffichee, titreGoogle } from './titre-google'

// Vrais produits du catalogue, relevés le 23/12/2026 :
// [nom, fournisseur, type, étiquettes, custom.format, options de la 1re variante].
type Reel = [string, string, string, string[], string | null, [string, string][]]
const CATALOGUE: Reel[] = [
  ["HIT EAA", "DY Nutrition", "Acides aminés", [], "360 g", [["Saveur", "Blood Orange"]]],
  ["Whey Native Protimuscle", "Nutrimuscle", "Protéines", [], "500 g / 1 kg / 2,25 kg", [["Saveur", "Caramel Salé Pécan"], ["Format", "500 g"]]],
  ["Micronized Creatine Monohydrate", "Dedicated", "Créatine", [], "Pot de 500 g (100 mesures de 5 g)", [["Poids", "500g"]]],
  ["Mutant Mass", "Mutant", "Protéines", ["gainer"], null, [["Saveur", "Triple Chocolate"], ["Poids", "2.27kg"]]],
  ["Shadowhey Isolate - Whey Isolate 2 kg", "DY Nutrition", "Protéines", [], "Pot de 2 kg (environ 66 doses de 30 g)", [["Saveur", "Chocolate"]]],
  ["Moonstruck II", "Zoomad", "Pré-workout", [], "510 g", [["Saveur", "Banana Kick"]]],
  ["Moonstruck GLOW - Pré-Workout", "Zoomad", "Pré-workout", [], "494 g, environ 30 doses", [["Saveur", "Licorice Fruit"]]],
  ["Native Iso Blend", "Nutrimuscle", "Protéines", [], "900 g (30 doses) / 1,8 kg (60 doses)", [["Saveur", "Vanille"], ["Poids", "900 g"]]],
  ["Creatine Monohydrate DY - 300 g Neutre", "DY Nutrition", "Créatine", [], "Pot de 300 g (60 mesures de 5 g)", [["Format", "300 g — Neutre"]]],
  ["Créatine Monohydrate PER4M - 400 g", "PER4M", "Créatine", [], "Pot de 400 g (80 doses de 5 g)", [["Format", "400 g"]]],
  ["Electrolyte Powder - Électrolytes en poudre 264 g", "Optimum Nutrition", "Santé", [], "264 g, 33 doses de 8 g", [["Saveur", "Lemon"]]],
  ["Element Whey Corgenic - Whey Concentrée 1 kg", "Corgenic", "Protéines", [], "1 kg, environ 40 doses de 25 g", [["Saveur", "Chocolat"]]],
  ["Sub Zero Corgenic - Whey Isolate 1 kg", "Corgenic", "Protéines", [], "1 kg, environ 37 doses de 27 g", [["Saveur", "Chocolat"]]],
  ["Smart Bar PhD - Barre Protéinée 64 g", "PhD", "Barres protéinées", [], "Barre de 64 g, avec édulcorants", [["Saveur", "Salted Caramel"]]],
  ["Whey Protein PER4M - 810 g et 1,8 kg", "PER4M", "Protéines", [], "1,8 kg (60 doses de 30 g) ou 810 g (27 doses)", [["Saveur", "Vanilla Creme"], ["Poids", "1,8 kg"]]],
  ["Pump 3G - Pré-Workout Sans Stimulant 375 g", "Applied Nutrition", "Pré-workout", [], "375 g, 25 doses de 15 g", [["Saveur", "Fruit Burst"]]],
  ["L-Arginine 1500 - Gélules", "Applied Nutrition", "Acides aminés", [], "120 gélules, 60 portions", [["Format", "120 gélules"]]],
  ["C4 Energy Shot - Shot Pré-Workout 60 ml", "Cellucor", "Boissons", [], "60 ml, 1 shot prêt à boire", [["Saveur", "Citrus Berry"]]],
  ["Zinc Albion Swanson 30 mg - 90 gélules", "Swanson", "Santé", [], null, [["Title", "Default Title"]]],
  ["Animal Pak - 44 sachets", "Animal", "Santé", [], "Boîte de 44 sachets, 1 sachet par jour", [["Title", "Default Title"]]],
  ["Oméga 3", "Eric Favre", "Santé", [], "120 capsules", [["Format", "À l'unité"]]],
  ["Vitamine C + Zinc - Effervescent", "Eric Favre", "Santé", [], "Tube de 20 comprimés effervescents", [["Format", "20 effervescents"]]],
  ["Pack Petit-déjeuner protéiné - Crème de riz, whey et sirop", "BodyStart Nutrition", "Pack", [], null, [["Parfum de la crème de riz", "Chocolate Fudge"], ["Parfum de la whey", "Chocolat"]]],
  ["Pack Booster Renaissance", "Renaissance", "Pré-workout", [], null, [["Title", "Default Title"]]],
  ["Coffret Muscle - Noël", "BodyStart Nutrition", "Coffret", [], null, [["Parfum de la whey", "Chocolat"]]],
  ["Protein Water ON - Eau Protéinée 350 ml", "Optimum Nutrition", "Boissons", [], "Bouteille de 350 ml", [["Saveur", "Tropical Fruits"]]],
  ["CBUM Essential - Pré-Workout", "Raw Nutrition", "Pré-workout", [], null, [["Saveur", "Peach Mango"]]],
  ["BCAA 8.1.1 Zero - Acides Aminés Branchés 500 g", "Eric Favre", "Acides aminés", [], "500 g, environ 80 doses de 6 g", [["Saveur", "Fraise Basilic"]]],
  ["Shaker Fit Eric Favre - 500 ml Bleu", "Eric Favre", "Accessoires", [], null, [["Couleur", "Bleu"]]],
  ["T-Shirt MuscleTech - Noir", "MuscleTech", "Accessoires", [], null, [["Taille", "XL"]]],
]
const titre = ([title, vendor, productType, tags, format, options]: Reel) =>
  titreGoogle({ title, vendor, productType, tags, format: format ? { value: format } : null }, options.map(([name, value]) => ({ name, value })))

describe('titres du flux Google', () => {
  it('marque + nom + type + format + parfum, sans répétition', () => {
    expect(CATALOGUE.map(titre)).toEqual([
      "DY Nutrition (Dorian Yates) HIT EAA 360 g Blood Orange",
      "Nutrimuscle Whey Native Protimuscle 500 g Caramel Salé Pécan",
      "Dedicated Nutrition Micronized Creatine Monohydrate 500 g",
      "Mutant Mass gainer 2,27 kg Triple Chocolate",
      "DY Nutrition (Dorian Yates) Shadowhey Isolate Whey Isolate 2 kg Chocolate",
      "Zoomad Moonstruck II pré-workout 510 g Banana Kick",
      "Zoomad Moonstruck GLOW Pré-Workout 494 g Licorice Fruit",
      "Nutrimuscle Native Iso Blend protéine 900 g Vanille",
      "DY Nutrition (Dorian Yates) Creatine Monohydrate 300 g Neutre",
      "PER4M Créatine Monohydrate 400 g",
      "Optimum Nutrition Electrolyte Powder Électrolytes en poudre 264 g Lemon",
      "Corgenic Element Whey Concentrée 1 kg Chocolat",
      "Corgenic Sub Zero Whey Isolate 1 kg Chocolat",
      "PhD Smart Bar Barre Protéinée 64 g Salted Caramel",
      "PER4M Whey Protein 1,8 kg Vanilla Creme",
      "Applied Nutrition Pump 3G Pré-Workout Sans Stimulant 375 g Fruit Burst",
      "Applied Nutrition L-Arginine 1500 120 gélules",
      "Cellucor C4 Energy Shot Pré-Workout 60 ml Citrus Berry",
      "Swanson Zinc Albion 30 mg 90 gélules",
      "Animal Pak 44 sachets",
      "Eric Favre Oméga 3 120 capsules",
      "Eric Favre Vitamine C + Zinc Effervescent 20 comprimés",
      "Pack Petit-déjeuner protéiné Crème de riz, whey et sirop Chocolate Fudge, Chocolat",
      "Pack Booster Renaissance",
      "Coffret Muscle Noël Chocolat",
      "Optimum Nutrition Protein Water Eau Protéinée 350 ml Tropical Fruits",
      "Raw Nutrition CBUM Essential Pré-Workout Peach Mango",
      "Eric Favre BCAA 8.1.1 Zero Acides Aminés Branchés 500 g Fraise Basilic",
      "Eric Favre Shaker Fit 500 ml Bleu",
      "MuscleTech T-Shirt Noir XL",
    ])
  })

  it('parfum écrit dans le nom : après le format', () => {
    expect(titre(['Muesli Protéiné - Chocolat', 'Nutrimuscle', 'Snacks', [], null, [['Format', '500 g']]])).toBe('Nutrimuscle Muesli Protéiné 500 g Chocolat')
    expect(titre(['Critical Cookie - Cookie Protéiné 73 g', 'Applied Nutrition', 'Snacks', [], null, [['Saveur', 'Double Chocolate']]])).toBe('Applied Nutrition Critical Cookie Protéiné 73 g Double Chocolate')
  })

  it('jamais sans marque hors packs, jamais plus de 150 signes, ni prix, ni promesse, ni tiret long', () => {
    for (const p of CATALOGUE) {
      const t = titre(p)
      const marque = marqueAffichee(p[1])
      if (!estPack({ title: p[0] })) expect(t.startsWith(marque!), t).toBe(true)
      expect(t.length).toBeLessThanOrEqual(150)
      expect(t).not.toMatch(/€|promo|en stock|offert|[\u2013\u2014]|\s{2}|undefined|null/i)
    }
    expect(titreGoogle({ title: 'Mot '.repeat(60), vendor: 'Marque', productType: null, tags: [] }, []).length).toBeLessThanOrEqual(150)
  })
})
