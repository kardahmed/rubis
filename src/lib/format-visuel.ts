// Le format d'un visuel, dit comme dans le gestionnaire de pubs : 9:16, 4:5, 1:1… Rien quand la taille n'est pas connue
// ou ne tombe sur aucun format courant (à 3 % près).
const FORMATS: [number, string][] = [
  [9 / 16, '9:16'],
  [2 / 3, '2:3'],
  [3 / 4, '3:4'],
  [4 / 5, '4:5'],
  [1, '1:1'],
  [5 / 4, '5:4'],
  [4 / 3, '4:3'],
  [3 / 2, '3:2'],
  [16 / 9, '16:9'],
  [1.91, '1,91:1'],
]
export function formatVisuel(largeur: number | null, hauteur: number | null) {
  if (!largeur || !hauteur) return ''
  const r = largeur / hauteur
  return FORMATS.find(([v]) => Math.abs(r - v) / v < 0.03)?.[1] ?? ''
}
