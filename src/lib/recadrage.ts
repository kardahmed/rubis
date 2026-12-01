// Garde le chèque seul : découpe la photo au cadre lu par l'IA, puis la remet à l'endroit.
// Deux passages : un premier cadre sur la photo entière, puis un cadre plus serré sur le premier découpage.
import sharp from 'sharp'
import { cadrerCheque, type Cadre } from './lecture'

type Rotation = 0 | 90 | 180 | 270

async function decouper(octets: Uint8Array, cadre: Cadre, marge: number) {
  const image = sharp(octets).rotate()
  const { width: l = 0, height: h = 0 } = await image.metadata()
  if (!l || !h) return null
  const x0 = Math.max(0, Math.floor((cadre.gauche / 1000 - marge) * l))
  const y0 = Math.max(0, Math.floor((cadre.haut / 1000 - marge) * h))
  const x1 = Math.min(l, Math.ceil((cadre.droite / 1000 + marge) * l))
  const y1 = Math.min(h, Math.ceil((cadre.bas / 1000 + marge) * h))
  if (x1 - x0 < 100 || y1 - y0 < 60) return null
  return new Uint8Array(await image.extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).jpeg({ quality: 92 }).toBuffer())
}

// `premier` : le cadre et la rotation déjà lus avec les champs du chèque, quand on les a.
export async function garderCheque(octets: Uint8Array, premier?: { cadre: Cadre | null; rotation: Rotation } | null) {
  try {
    const un = premier ?? (await cadrerCheque(octets, 'image/jpeg'))
    if (!un?.cadre) return null
    let decoupe = await decouper(octets, un.cadre, 0.04)
    if (!decoupe) return null
    let rotation = un.rotation
    // Second passage sur le découpage : le chèque y est grand, le cadre est plus précis.
    const deux = await cadrerCheque(decoupe, 'image/jpeg')
    if (deux?.cadre) {
      const serre = await decouper(decoupe, deux.cadre, 0.012)
      if (serre) decoupe = serre
      rotation = deux.rotation
    }
    const final = rotation ? sharp(decoupe).rotate(rotation) : sharp(decoupe)
    return new Uint8Array(await final.jpeg({ quality: 88 }).toBuffer())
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
