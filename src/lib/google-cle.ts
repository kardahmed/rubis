import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto'

// La clé de Rubis chez Google : l'identifiant et le code secret de son « ID client OAuth », lus dans les variables
// d'environnement du serveur. Leur nom ne commence pas par NEXT_PUBLIC_ : ils ne partent jamais vers le navigateur.
const lue = (valeur: string | undefined) => (valeur ?? '').trim().replace(/^["']+|["']+$/g, '').trim()
const ID = lue(process.env.GOOGLE_CLIENT_ID)
const SECRET = lue(process.env.GOOGLE_CLIENT_SECRET)

export const googlePret = () => /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/i.test(ID) && SECRET.length >= 16
export const identifiantGoogle = () => ID
export const secretGoogle = () => SECRET

// Ce que Rubis demande à Google : son email (pour savoir quel compte est connecté) et l'accès au Drive,
// pour créer les dossiers des clients, y déposer leurs fichiers et les relire.
export const PORTEES = ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/drive']

export function adresseFenetreGoogle(retour: string, etat: string) {
  const p = new URLSearchParams({
    client_id: ID,
    redirect_uri: retour,
    state: etat,
    response_type: 'code',
    scope: PORTEES.join(' '),
    // « offline » + « consent » : Google rend un jeton durable, qui permet à Rubis de travailler sans fenêtre.
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`
}

export const TEMOIN_GOOGLE = 'rubis_google_etat'
export const nouvelEtatGoogle = () => randomBytes(24).toString('base64url')
export function memeEtatGoogle(a: string, b: string) {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y)
}

// Le jeton de Google est écrit chiffré dans la base (AES-256-GCM), avec une clé tirée du code secret.
const cle = () => createHash('sha256').update(`rubis:google:jeton:${SECRET}`).digest()

export function chiffrerGoogle(clair: string) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', cle(), iv)
  const corps = Buffer.concat([c.update(clair, 'utf8'), c.final()])
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), corps.toString('base64url')].join('.')
}

export function dechiffrerGoogle(ecrit: string): string | null {
  const [version, iv, sceau, corps] = ecrit.split('.')
  if (version !== 'v1' || !iv || !sceau || !corps) return null
  try {
    const d = createDecipheriv('aes-256-gcm', cle(), Buffer.from(iv, 'base64url'))
    d.setAuthTag(Buffer.from(sceau, 'base64url'))
    return Buffer.concat([d.update(Buffer.from(corps, 'base64url')), d.final()]).toString('utf8')
  } catch {
    return null
  }
}
