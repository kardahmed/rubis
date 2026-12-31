import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { secretMeta } from './meta-cle'

// Le fichier d'une publication, tel que Meta vient le chercher (envoi automatique, maquette validée le 31/12/2026).
// Meta ne publie que ce qu'il peut télécharger lui-même : Rubis lui donne une adresse à usage court, signée avec une clé
// tirée de la clé secrète de l'application. L'adresse ne s'invente pas, ne vaut que pour ce fichier, et s'éteint seule.
// Ce fichier ne s'importe que côté serveur.

// L'adresse publique de Rubis : celle que Meta doit pouvoir joindre (jamais celle qu'un appel interne aurait vue).
export const SITE = 'https://rubis.ahmatkard.com'

// « jpeg » : une image, rendue en JPEG à la largeur demandée (Instagram n'accepte que le JPEG) ; « brut » : le fichier tel quel.
export type JetonMedia = { proprio: string; fichier: string; mode: 'brut' | 'jpeg'; largeur: number }

const cle = () => createHash('sha256').update(`rubis:media:${secretMeta()}`).digest()
const sceau = (corps: string) => createHmac('sha256', cle()).update(corps).digest('base64url')

// L'adresse d'un fichier du Drive pour Meta, valable trois heures (le temps de préparer, de publier, et d'un nouvel essai).
export function adresseMedia(m: { proprio: string; fichier: string; type: string; nom: string; largeur?: number }, minutes = 180) {
  const image = m.type.startsWith('image/')
  const corps = Buffer.from(JSON.stringify({ u: m.proprio, f: m.fichier, e: Math.floor(Date.now() / 1000) + minutes * 60, m: image ? 'j' : 'b', l: m.largeur ?? 1440 })).toString('base64url')
  const nom = image ? 'image.jpg' : /\.mov$/i.test(m.nom) || m.type === 'video/quicktime' ? 'video.mov' : 'video.mp4'
  return `${SITE}/api/publications/media/${corps}.${sceau(corps)}/${nom}`
}

export function lireJetonMedia(jeton: unknown): JetonMedia | null {
  if (typeof jeton !== 'string' || jeton.length > 600) return null
  const [corps, signe, reste] = jeton.split('.')
  if (!corps || !signe || reste !== undefined) return null
  const attendu = Buffer.from(sceau(corps))
  const recu = Buffer.from(signe)
  if (attendu.length !== recu.length || !timingSafeEqual(attendu, recu)) return null
  try {
    const o = JSON.parse(Buffer.from(corps, 'base64url').toString('utf8')) as { u?: unknown; f?: unknown; e?: unknown; m?: unknown; l?: unknown }
    if (typeof o.u !== 'string' || !/^[0-9a-f-]{36}$/i.test(o.u)) return null
    if (typeof o.f !== 'string' || !/^[A-Za-z0-9_-]{10,120}$/.test(o.f)) return null
    if (typeof o.e !== 'number' || o.e * 1000 < Date.now()) return null
    const largeur = typeof o.l === 'number' && o.l >= 320 && o.l <= 4096 ? Math.round(o.l) : 1440
    return { proprio: o.u, fichier: o.f, mode: o.m === 'j' ? 'jpeg' : 'brut', largeur }
  } catch {
    return null
  }
}
