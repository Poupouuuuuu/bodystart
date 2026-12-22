import { describe, expect, it } from 'vitest'
import { FAMILLES_PARFUM, familleParfum, fondFamille } from './parfums-familles'

// Tous les parfums du catalogue, relevé de l'admin du 22/12/2026 (115), et les
// 4 des fiches du 28/12 (Pump 3G, Moonstruck II ZERO).
const RELEVE: Record<string, string[]> = {
  chocolat: ['Brownie', 'Choco Brownie', 'Choco intense', 'Choco-Peanuts', 'Chocolat', 'Chocolat au lait', 'Chocolat beurre de cacahuètes', 'Chocolate', 'Chocolate Brownie', 'Chocolate Chip', 'Chocolate Creme', 'Chocolate Fudge', 'Chocolate Fudge Brownie', 'Dark Chocolate Peanut Butter', 'Double Chocolate', 'Fudge Brownie', 'Triple Chocolat', 'Triple Chocolate'],
  vanille: ['Vanilla', 'Vanilla Creme', 'Vanilla Ice Cream', 'Vanille', 'Vanille de Madagascar'],
  cookie: ['Choco-cookie', 'Chocolate Chip Cookie Dough', 'Cookie', 'Cookie Dough', 'Cookie cream', 'Cookies & Cream', "Cookies 'N Cream", 'Cookies and Cream'],
  'fruits-rouges': ['Berry Blast', 'Cerise', 'Cerise-Fraise', 'Cherry', 'Cherry Slushie', 'Devil Cherry', 'Forest Berries', 'Fraise', 'Fraise Basilic', 'Framboise', 'Framboisier', 'Fruits Rouges', 'Sour Cherry', 'Strawberry', 'Strawberry Cream', 'Strawberry Creme', 'Trois Baies'],
  caramel: ['Caramel Biscuit', 'Caramel Salé Pécan', 'Salted Caramel', 'Salted Caramel & Chocolate Chip'],
  'noisette-pistache': ['Amande Pistache', 'Chocolat Noisette', 'Chocotella', 'Pistache', 'Pistachio'],
  fruits: ['Ananas', 'Apple Burst', 'Apple Raspberry', 'Blood Orange', 'Blue Raspberry', 'Citron', 'Citrus Berry', 'Cloudy Lemonade', 'Fruit Burst', 'Fruit Candy', 'Fruit Fight', 'Fruit Punch', 'Grape', 'Ice Melon', 'Icy Blue Raz', 'Kiwi Poire', 'Lemon', 'Lemon Meringue Pie', 'Lemonade', 'Lime Lemon', 'Mad Mango', 'Mango', 'Millions Apple', 'Orange', 'Passion', 'Pastèque', 'Peach', 'Pineapple', 'Pink Lemonade', 'Piña Colada', 'Poire', 'Pomme', 'Pêche', 'Pêche Ice Tea', 'Sour Apple', 'Tangy Orange', 'Tropical', 'Tropical Fruits', 'Tropical Sourz', 'Twisted Limeade', 'Watermelon'],
}
const SANS_FAMILLE = ['Apple Strudel', 'Blue Lagoon', 'Blueberry Muffin', 'Bubble Gum', 'Café latte', 'Candy Coke', 'Cinnamon Donut', 'Cola', 'Cosmic Rainbow', 'Matcha Latte', 'Neutre', 'Peanut Butter Cup', 'Rainbow Candy', 'Slush Puppie', 'Sour Bombs', 'Sour Candy Chews', 'White', 'White Chocolate', 'White Chocolate & Raspberry', 'White Chocolate Crisp', 'White Chocolate Hazelnut']

describe('familleParfum', () => {
  it('range chaque parfum du catalogue dans la bonne famille', () => {
    for (const [cle, noms] of Object.entries(RELEVE)) for (const nom of noms) expect([nom, familleParfum(nom)]).toEqual([nom, cle])
    expect(Object.values(RELEVE).flat().length + SANS_FAMILLE.length).toBe(119)
  })
  it('laisse sans famille ce qui n’en a pas, plutôt que de deviner', () => {
    for (const nom of SANS_FAMILLE) expect([nom, familleParfum(nom)]).toEqual([nom, null])
  })
  it('les sept familles de la maquette, une ou deux teintes', () => {
    expect(FAMILLES_PARFUM.map((f) => f.cle).sort()).toEqual(Object.keys(RELEVE).sort())
    expect(fondFamille(FAMILLES_PARFUM[0])).toBe('#4A2A1A')
    expect(fondFamille(FAMILLES_PARFUM[2])).toContain('linear-gradient')
  })
})
