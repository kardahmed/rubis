// Le fichier ou le dossier que désigne un lien de Drive (lu aussi dans le navigateur, pour l'aperçu du créatif).
const ID = '[A-Za-z0-9_-]{10,}'

export function lienDrive(url: string): { dossier?: string; fichier?: string } | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (!['drive.google.com', 'docs.google.com'].includes(u.hostname)) return null
  const dossier = u.pathname.match(new RegExp(`/folders/(${ID})`))?.[1]
  if (dossier) return { dossier }
  const fichier = u.pathname.match(new RegExp(`/(?:file/)?d/(${ID})`))?.[1] ?? u.searchParams.get('id')
  return fichier && new RegExp(`^${ID}$`).test(fichier) ? { fichier } : null
}

