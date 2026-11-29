// Fichier CSV lisible par Excel en français : point-virgule entre les colonnes, accents conservés.

type Cellule = string | number | null | undefined

function cellule(v: Cellule) {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') return String(v)
  // Un texte qui commence par = + - @ serait lu comme une formule par le tableur : on le neutralise.
  const texte = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[";\r\n]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte
}

export const csv = (lignes: Cellule[][]) => `﻿${lignes.map((l) => l.map(cellule).join(';')).join('\r\n')}\r\n`
