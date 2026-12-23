import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto'

// La clé de Rubis chez TikTok (étape 1 validée le 21/12/2026) : l'App ID et le Secret de son application « Rubis », lus dans
// les variables d'environnement du serveur. Leur nom ne commence pas par NEXT_PUBLIC_ : ils ne partent jamais vers le
// navigateur. Ce fichier ne s'importe que depuis une route, une action serveur ou une page rendue sur le serveur.
// Une valeur collée à la main peut garder un espace, un retour à la ligne ou des guillemets : ils sont retirés.
const lue = (valeur: string | undefined) => (valeur ?? '').trim().replace(/^["']+|["']+$/g, '').trim()
const ID = lue(process.env.TIKTOK_APP_ID)
const SECRET = lue(process.env.TIKTOK_APP_SECRET)

export const tiktokPret = () => /^\d{5,32}$/.test(ID) && SECRET.length >= 16
export const identifiantTiktok = () => ID
export const secretTiktok = () => SECRET

// Ce que l'application « Rubis » demande à TikTok, dit comme sur la page « TikTok » (droits choisis chez TikTok le 21/12/2026).
export const DROITS_TIKTOK = [
  'Lire tes comptes pub et leurs chiffres',
  'Créer tes campagnes, ad groups et pubs, en pause',
  'Mettre en pause ou allumer une campagne, sur ton ordre',
  'Envoyer tes images et tes vidéos',
  'Lire le journal des modifications',
]

// L'adresse de la fenêtre de TikTok : j'y choisis les comptes pub que je donne à Rubis.
export function adresseFenetreTiktok(retour: string, etat: string) {
  const p = new URLSearchParams({ app_id: ID, state: etat, redirect_uri: retour })
  return `https://business-api.tiktok.com/portal/auth?${p.toString()}`
}

// Le témoin qui relie le départ vers TikTok à son retour : sans lui, la réponse n'est pas acceptée.
export const TEMOIN_TIKTOK = 'rubis_tiktok_etat'
export const nouvelEtatTiktok = () => randomBytes(24).toString('base64url')
export function memeEtatTiktok(a: string, b: string) {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y)
}

// Le jeton de TikTok est écrit chiffré dans la base (AES-256-GCM). La clé de chiffrement se tire du Secret de l'application :
// une copie de la base seule ne suffit donc pas à le lire. Si le Secret change, il suffit de reconnecter TikTok.
const cle = () => createHash('sha256').update(`rubis:tiktok:jeton:${SECRET}`).digest()

export function chiffrerTiktok(clair: string) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', cle(), iv)
  const corps = Buffer.concat([c.update(clair, 'utf8'), c.final()])
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), corps.toString('base64url')].join('.')
}

export function dechiffrerTiktok(ecrit: string): string | null {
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
