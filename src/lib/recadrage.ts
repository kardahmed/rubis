// Garde le chèque seul : découpe la photo au cadre lu par l'IA, puis la remet à l'endroit.
import sharp from 'sharp'
import type { Cadre } from './lecture'

// Une marge autour du cadre, pour ne rien couper du chèque.
const MARGE = 0.025

export async function recadrer(octets: Uint8Array, cadre: Cadre | null, rotation: 0 | 90 | 180 | 270) {
  if (!cadre && rotation === 0) return null
  try {
    const image = sharp(octets).rotate()
    const { width: l = 0, height: h = 0 } = await image.metadata()
    if (!l || !h) return null
    let suite = image
    if (cadre) {
      const x0 = Math.max(0, Math.floor((cadre.gauche / 1000 - MARGE) * l))
      const y0 = Math.max(0, Math.floor((cadre.haut / 1000 - MARGE) * h))
      const x1 = Math.min(l, Math.ceil((cadre.droite / 1000 + MARGE) * l))
      const y1 = Math.min(h, Math.ceil((cadre.bas / 1000 + MARGE) * h))
      if (x1 - x0 < 100 || y1 - y0 < 60) return null
      suite = suite.extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 })
    }
    if (rotation) suite = sharp(await suite.toBuffer()).rotate(rotation)
    return new Uint8Array(await suite.jpeg({ quality: 88 }).toBuffer())
  } catch {
    return null
  }
}

// Petit aperçu à montrer tout de suite dans le formulaire.
export async function apercu(octets: Uint8Array) {
  try {
    const petit = await sharp(octets).resize({ width: 900, withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer()
    return `data:image/jpeg;base64,${petit.toString('base64')}`
  } catch {
    return undefined
  }
}
