// Prépare une image dans le navigateur avant l'envoi : elle est réduite pour rester légère et lisible.
// Un PDF part tel quel.

async function charger(fichier: Blob) {
  const adresse = URL.createObjectURL(fichier)
  try {
    const image = new Image()
    image.src = adresse
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(adresse)
  }
}

// `cote` : plus grand côté en pixels. `type` : image/jpeg pour une photo, image/png pour un logo (fond transparent conservé).
export async function reduire(fichier: File, cote: number, type: 'image/jpeg' | 'image/png'): Promise<File> {
  if (fichier.type === 'application/pdf') return fichier
  const image = await charger(fichier)
  const echelle = Math.min(1, cote / Math.max(image.naturalWidth, image.naturalHeight))
  const toile = document.createElement('canvas')
  toile.width = Math.max(1, Math.round(image.naturalWidth * echelle))
  toile.height = Math.max(1, Math.round(image.naturalHeight * echelle))
  const dessin = toile.getContext('2d')
  if (!dessin) throw new Error('Dessin impossible')
  if (type === 'image/jpeg') {
    dessin.fillStyle = '#ffffff'
    dessin.fillRect(0, 0, toile.width, toile.height)
  }
  dessin.drawImage(image, 0, 0, toile.width, toile.height)
  const reduit = await new Promise<Blob | null>((fin) => toile.toBlob(fin, type, 0.86))
  if (!reduit) throw new Error('Image illisible')
  return new File([reduit], type === 'image/png' ? 'image.png' : 'image.jpg', { type })
}
