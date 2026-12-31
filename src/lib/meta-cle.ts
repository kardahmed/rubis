import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

// La clé de Rubis chez Meta : l'identifiant et la clé secrète de son application, lus dans les variables d'environnement
// du serveur. Leur nom ne commence pas par NEXT_PUBLIC_ : ils ne partent jamais vers le navigateur.
// Ce fichier ne s'importe que depuis une route, une action serveur ou une page rendue sur le serveur.
// Une valeur collée à la main peut garder un espace, un retour à la ligne ou des guillemets : ils sont retirés.
const lue = (valeur: string | undefined) => (valeur ?? '').trim().replace(/^["']+|["']+$/g, '').trim()
const ID = lue(process.env.META_APP_ID)
const SECRET = lue(process.env.META_APP_SECRET)
// Facultatif : la « configuration » créée chez Meta (Facebook Login for Business). Elle porte alors les permissions demandées.
// Une valeur qui n'est pas un numéro est ignorée : la fenêtre de Meta s'ouvre alors avec la liste des permissions.
const CONFIG = /^\d{5,32}$/.test(lue(process.env.META_CONFIG_ID)) ? lue(process.env.META_CONFIG_ID) : ''

// La version de l'API de Meta que Rubis appelle. Une version reste ouverte environ deux ans après sa sortie.
export const VERSION = 'v26.0'

export const metaPret = () => /^\d{5,32}$/.test(ID) && SECRET.length >= 16
// La clé secrète que Meta donne fait 32 caractères, chiffres et lettres de a à f. Sa forme se vérifie sans jamais la montrer.
export const formeSecretMeta = () => ({ longueur: SECRET.length, attendue: /^[0-9a-f]{32}$/i.test(SECRET) })
export const identifiantMeta = () => ID
export const secretMeta = () => SECRET
// Le jeton de l'application : il sert seulement à demander à Meta si un jeton reçu est bien le nôtre.
export const jetonApp = () => `${ID}|${SECRET}`

// Ce que Rubis demande à Meta, dit comme sur la page « Meta ».
// « avec » : ce qui va avec elle chez Meta, sans ligne à part (une ligne n'est accordée que si tout l'est).
export const PERMISSIONS: { nom: string; label: string; avec?: string[] }[] = [
  { nom: 'ads_read', label: 'Lire tes pubs et leurs chiffres' },
  { nom: 'pages_read_engagement', label: 'Lire le contenu de tes pages' },
  { nom: 'pages_show_list', label: 'Voir la liste de tes pages' },
  { nom: 'ads_management', label: 'Gérer tes pubs' },
  // Sans elle, Meta ne donne ni le BM d'un compte pub, ni les pages tenues à travers un BM.
  { nom: 'business_management', label: 'Accéder à tes BM' },
  // L'envoi automatique des publications (maquette validée le 31/12/2026).
  { nom: 'pages_manage_posts', label: 'Publier sur tes pages' },
  { nom: 'instagram_content_publish', label: 'Publier sur tes comptes Instagram', avec: ['instagram_basic'] },
]
export const permissionAccordee = (p: { nom: string; avec?: string[] }, accordees: string[]) => [p.nom, ...(p.avec ?? [])].every((n) => accordees.includes(n))

// L'adresse de la fenêtre de Meta. « redemander » : Meta repropose ce qui a été refusé la fois d'avant.
export function adresseFenetre(retour: string, etat: string, redemander = false) {
  const p = new URLSearchParams({ client_id: ID, redirect_uri: retour, state: etat, response_type: 'code' })
  if (CONFIG) p.set('config_id', CONFIG)
  else p.set('scope', PERMISSIONS.flatMap((x) => [x.nom, ...(x.avec ?? [])]).join(','))
  if (redemander) p.set('auth_type', 'rerequest')
  return `https://www.facebook.com/${VERSION}/dialog/oauth?${p.toString()}`
}

// Le témoin qui relie le départ vers Meta à son retour : sans lui, la réponse n'est pas acceptée.
export const TEMOIN = 'rubis_meta_etat'
export const nouvelEtat = () => randomBytes(24).toString('base64url')
export function memeEtat(a: string, b: string) {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y)
}

// La preuve que l'appel vient bien du serveur de Rubis : Meta la vérifie avec la clé secrète de l'application.
export const preuve = (jeton: string) => createHmac('sha256', SECRET).update(jeton).digest('hex')

// Le jeton de Meta est écrit chiffré dans la base (AES-256-GCM). La clé de chiffrement se tire de la clé secrète de l'application :
// une copie de la base seule ne suffit donc pas à le lire. Si la clé secrète change, il suffit de reconnecter Meta.
const cle = () => createHash('sha256').update(`rubis:meta:jeton:${SECRET}`).digest()

export function chiffrer(clair: string) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', cle(), iv)
  const corps = Buffer.concat([c.update(clair, 'utf8'), c.final()])
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), corps.toString('base64url')].join('.')
}

export function dechiffrer(ecrit: string): string | null {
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
