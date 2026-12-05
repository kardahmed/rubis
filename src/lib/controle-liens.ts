import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

// Le contrôle avant d'accepter un plan : le lien de destination répond-il, le dossier du créatif s'ouvre-t-il ?
// Rubis appelle l'adresse une fois, sans suivre de redirection, et seulement vers un site public :
// jamais une adresse IP, un nom local ou une machine du réseau interne.

export type Controle = 'ok' | 'ko' | 'aucun'

const privee = (ip: string): boolean => {
  if (ip.includes(':')) {
    const v6 = ip.toLowerCase()
    if (v6 === '::' || v6 === '::1' || v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe8') || v6.startsWith('fe9') || v6.startsWith('fea') || v6.startsWith('feb')) return true
    const v4 = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
    return v4 ? privee(v4[1]) : false
  }
  const [a, b] = ip.split('.').map(Number)
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19))
}

// L'adresse est-elle sûre à appeler ? https, un nom de site public, qui ne pointe vers aucune adresse privée.
async function adresseSure(url: string): Promise<URL | null> {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null
  const hote = u.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (!hote.includes('.') || isIP(hote) || /(^|\.)(localhost|local|internal|lan|home|intranet)$/.test(hote)) return null
  try {
    const ips = await lookup(hote, { all: true })
    if (!ips.length || ips.some((x) => privee(x.address))) return null
  } catch {
    return null
  }
  return u
}

async function appeler(u: URL) {
  const r = await fetch(u, { method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(4000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; Rubis, controle de lien)' } })
  await r.body?.cancel().catch(() => undefined)
  return r
}

// Le lien de destination répond : une page, ou une redirection (un raccourci, la version mobile).
export async function lienRepond(url: string): Promise<Controle> {
  if (!url) return 'aucun'
  const u = await adresseSure(url)
  if (!u) return 'ko'
  try {
    const r = await appeler(u)
    return r.status < 400 ? 'ok' : 'ko'
  } catch {
    return 'ko'
  }
}

// Le dossier du créatif s'ouvre sans compte : un dossier Drive non partagé renvoie vers la page de connexion de Google.
export async function creatifSouvre(url: string): Promise<Controle> {
  if (!url) return 'aucun'
  const u = await adresseSure(url)
  if (!u) return 'ko'
  try {
    const r = await appeler(u)
    if (r.status >= 400) return 'ko'
    const vers = r.headers.get('location') ?? ''
    if (r.status >= 300 && /accounts\.google\.com|ServiceLogin/i.test(vers)) return 'ko'
    return 'ok'
  } catch {
    return 'ko'
  }
}

// Plusieurs liens d'un coup, chacun une seule fois.
export async function controlerLiens(liens: { url: string; genre: 'lien' | 'creatif' }[]) {
  const uniques = [...new Map(liens.filter((l) => l.url).map((l) => [`${l.genre}|${l.url}`, l])).values()]
  const resultats = await Promise.all(uniques.map(async (l) => [`${l.genre}|${l.url}`, l.genre === 'lien' ? await lienRepond(l.url) : await creatifSouvre(l.url)] as const))
  const parCle = new Map(resultats)
  return (genre: 'lien' | 'creatif', url: string): Controle => (url ? (parCle.get(`${genre}|${url}`) ?? 'ko') : 'aucun')
}
