import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import type { Preuve } from './connaissances'
import { ADRESSE_IA, PAYS_IA, cleIA, entetesIA, refusIA } from './ia'

// Nigrou analyste, lot 3 : « Ajouter une source » (maquette validée le 16/12/2026). Ahmad donne un lien ou un texte,
// Nigrou le lit et propose ce qu'il en garde, avec ce que la source ne dit pas. Tout arrive « À valider ».

// ---------- Ouvrir le lien ----------

// Une adresse privée ou locale : jamais ouverte depuis le serveur.
const privee = (ip: string) => {
  if (ip.includes(':')) {
    const a = ip.toLowerCase()
    return a === '::1' || a === '::' || a.startsWith('fc') || a.startsWith('fd') || a.startsWith('fe8') || a.startsWith('fe9') || a.startsWith('fea') || a.startsWith('feb') || a.startsWith('::ffff:')
  }
  const [x, y] = ip.split('.').map(Number)
  return x === 10 || x === 127 || x === 0 || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168) || (x === 169 && y === 254) || (x === 100 && y >= 64 && y <= 127) || x >= 224
}
async function adressePublique(u: URL): Promise<boolean> {
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false
  const hote = u.hostname.replace(/^\[|\]$/g, '')
  if (isIP(hote) || !hote.includes('.') || /\.(local|internal|lan|home|localhost)$/i.test(hote) || hote === 'localhost') return false
  try {
    const adresses = await lookup(hote, { all: true })
    return adresses.length > 0 && adresses.every((a) => !privee(a.address))
  } catch {
    return false
  }
}

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç' }
// Le texte d'une page : sans scripts ni styles, les balises enlevées, les blancs resserrés.
export function texteDePage(html: string): { titre: string; texte: string } {
  const titre = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').replace(/\s+/g, ' ').trim()
  const brut = html
    .replace(/<head\b[\s\S]*?<\/head>/i, ' ')
    .replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|br)\s*>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff)))
    .replace(/&([a-z]+);/gi, (tout, nom) => ENTITES[String(nom).toLowerCase()] ?? tout)
  const texte = brut
    .split('\n')
    .map((l) => l.replace(/[ \t\r\f\v]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
  return { titre: titre.replace(/&([a-z]+);/gi, (tout, nom) => ENTITES[String(nom).toLowerCase()] ?? tout).slice(0, 200), texte }
}

export type PageLue = { ok: true; titre: string; texte: string; url: string } | { ok: false; erreur: string }
// Ouvre un lien public (https seulement), en suivant au plus trois redirections, chacune revérifiée.
export async function ouvrirLien(lien: string): Promise<PageLue> {
  let u: URL
  try {
    u = new URL(lien)
  } catch {
    return { ok: false, erreur: 'Ce lien n’est pas une adresse valide.' }
  }
  // Vingt secondes pour toute l'ouverture, redirections et lecture de la page comprises : l'hébergeur coupe une requête
  // à 120 secondes, et la lecture par l'IA (90 secondes au plus) vient après, dans la même requête.
  const delai = AbortSignal.timeout(20_000)
  for (let saut = 0; saut < 4; saut++) {
    if (!(await adressePublique(u))) return { ok: false, erreur: 'Rubis n’ouvre que des liens publics en https.' }
    let r: Response
    try {
      r = await fetch(u, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Rubis/1.0)', Accept: 'text/html,text/plain;q=0.9', 'Accept-Language': 'fr,en;q=0.8' }, signal: delai })
    } catch {
      return { ok: false, erreur: 'Le site n’a pas répondu. Colle le texte de la page à la place.' }
    }
    if (r.status >= 300 && r.status < 400) {
      const suite = r.headers.get('location')
      if (!suite) return { ok: false, erreur: 'Le site renvoie ailleurs sans dire où. Colle le texte de la page à la place.' }
      try {
        u = new URL(suite, u)
      } catch {
        return { ok: false, erreur: 'Le site renvoie vers une adresse invalide.' }
      }
      continue
    }
    if (!r.ok) return { ok: false, erreur: `Le site a refusé d’ouvrir la page (réponse ${r.status}). Colle le texte de la page à la place.` }
    const genre = r.headers.get('content-type') ?? ''
    if (!/text\/html|text\/plain|application\/xhtml/i.test(genre)) return { ok: false, erreur: 'Ce lien n’est pas une page de texte. Colle le texte à la place.' }
    // Au plus 1,5 Mo : une page d'article tient largement dedans.
    const lecteur = r.body?.getReader()
    if (!lecteur) return { ok: false, erreur: 'La page est vide.' }
    const morceaux: Uint8Array[] = []
    let taille = 0
    try {
      while (taille < 1_500_000) {
        const { done, value } = await lecteur.read()
        if (done || !value) break
        morceaux.push(value)
        taille += value.length
      }
    } catch {
      // Le délai est passé pendant la lecture : ce qui est déjà arrivé sert, s'il y en a.
      if (taille === 0) return { ok: false, erreur: 'Le site n’a pas répondu. Colle le texte de la page à la place.' }
    }
    lecteur.cancel().catch(() => null)
    const html = new TextDecoder('utf-8', { fatal: false }).decode(Buffer.concat(morceaux))
    const { titre, texte } = /text\/plain/i.test(genre) ? { titre: '', texte: html } : texteDePage(html)
    if (texte.length < 400) return { ok: false, erreur: 'La page ne donne presque pas de texte (elle demande peut-être une connexion). Colle le texte à la place.' }
    return { ok: true, titre, texte: texte.slice(0, 45_000), url: u.toString() }
  }
  return { ok: false, erreur: 'Trop de redirections. Colle le texte de la page à la place.' }
}

// ---------- Lire la source ----------

export type Proposition = { titre: string; phrase: string; preuve: Preuve; source_nom: string; source_date: string; dit: string; change: string; ne_dit_pas: string; usage: string }

// Les sites des plateformes elles-mêmes : seule une source de cette liste peut être « Officiel ».
const OFFICIELS = /(^|\.)(facebook\.com|fb\.com|meta\.com|facebookblueprint\.com|instagram\.com|whatsapp\.com|google\.com|blog\.google|youtube\.com|tiktok\.com|snapchat\.com|snap\.com|linkedin\.com)$/i
export const estOfficiel = (lien: string) => {
  try {
    return OFFICIELS.test(new URL(lien).hostname)
  } catch {
    return false
  }
}

const t = { type: 'string' }
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['connaissances'],
  properties: {
    connaissances: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['titre', 'phrase', 'source_nom', 'source_date', 'dit', 'change', 'ne_dit_pas', 'usage'],
        properties: { titre: t, phrase: t, source_nom: t, source_date: t, dit: t, change: t, ne_dit_pas: t, usage: t },
      },
    },
  },
}
const CONSIGNE = `Tu es Nigrou, l’analyste publicitaire d’Ahmad, media buyer en Algérie. Ahmad te donne une SOURCE (un article, une page d’aide, une note) sur une plateforme publicitaire. Tu en tires ce qui vaut d’être retenu pour gérer ses campagnes : de une à quatre connaissances, pas plus, les plus utiles d’abord. Si la source ne dit rien d’utile ou n’est pas sur la publicité, rends une liste vide.

Tu écris en français, au tutoiement, en phrases courtes et en mots simples, sans jargon et sans anglais.

Pour chaque connaissance :
- « titre » : quelques mots.
- « phrase » : ce que Nigrou sait, en une ou deux phrases, avec les chiffres de la source s’il y en a.
- « source_nom » : qui parle (« Engineering at Meta », « Aide Meta Business », « Jon Loomer »…).
- « source_date » : la date écrite dans la source (« 28 oct. 2026 »), ou une chaîne vide si elle n’en donne pas.
- « dit » : ce que dit la source, fidèlement, en deux ou trois phrases.
- « change » : ce que ça change pour des campagnes Meta d’un media buyer. Si ça ne change rien à régler, dis-le.
- « ne_dit_pas » : ce que la source ne dit pas, ce qu’elle ne prouve pas, qui a mesuré les chiffres. Ce champ n’est jamais vide.
- « usage » : ce que tu en feras dans tes analyses, en une phrase à la première personne.

Tes règles : tu n’ajoutes rien que la source ne dit pas. Tu ne recopies pas de longs passages : tu reformules. Un chiffre annoncé par la plateforme sur elle-même est « annoncé par la plateforme », pas prouvé. Une recommandation d’agence est une piste. Tu ne proposes jamais de date de fin ni de limite de diffusion.`

export type Lecture = { ok: true; propositions: Proposition[] } | { ok: false; erreur: string }
export async function lireSourceIA(source: { texte: string; titre: string; url: string }): Promise<Lecture> {
  const cle = cleIA()
  if (!cle) return { ok: false, erreur: 'Il manque la clé de l’IA (ANTHROPIC_API_KEY) dans les variables de l’hébergement.' }
  const modele = process.env.ANTHROPIC_MODEL_ANALYSE || 'claude-opus-5-5'
  const message = [source.url ? `LIEN : ${source.url}` : 'SOURCE COLLÉE PAR AHMAD (pas de lien)', source.titre ? `TITRE DE LA PAGE : ${source.titre}` : '', `SOURCE :\n${source.texte.slice(0, 45_000)}`].filter(Boolean).join('\n\n')
  let r: Response
  try {
    r = await fetch(ADRESSE_IA, {
      method: 'POST',
      headers: entetesIA(cle),
      body: JSON.stringify({ ...PAYS_IA, model: modele, max_tokens: 3500, system: CONSIGNE, messages: [{ role: 'user', content: message }], output_config: { format: { type: 'json_schema', schema: SCHEMA } } }),
      signal: AbortSignal.timeout(90_000),
    })
  } catch {
    return { ok: false, erreur: 'Nigrou a mis trop de temps à lire cette source. Réessaie, ou colle seulement le passage utile.' }
  }
  const corps = (await r.json().catch(() => null)) as { content?: { type: string; text?: string }[]; stop_reason?: string; error?: { message?: string } } | null
  if (!r.ok || !corps) return { ok: false, erreur: refusIA(r.status, corps?.error?.message, modele) }
  const brut = corps.content?.find((b) => b.type === 'text')?.text
  if (!brut || corps.stop_reason === 'max_tokens') return { ok: false, erreur: 'L’IA n’a pas fini sa réponse. Réessaie.' }
  try {
    const lu = JSON.parse(brut) as { connaissances?: Omit<Proposition, 'preuve'>[] }
    const coupe = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)
    // La preuve ne vient pas de l'IA : « Officiel » seulement quand le lien est celui de la plateforme elle-même.
    const preuve: Preuve = source.url && estOfficiel(source.url) ? 'officiel' : 'observe'
    const propositions = (Array.isArray(lu.connaissances) ? lu.connaissances : [])
      .slice(0, 4)
      .map((k) => ({ titre: coupe(k.titre, 160), phrase: coupe(k.phrase, 500), preuve, source_nom: coupe(k.source_nom, 200), source_date: coupe(k.source_date, 60), dit: coupe(k.dit, 2000), change: coupe(k.change, 2000), ne_dit_pas: coupe(k.ne_dit_pas, 2000), usage: coupe(k.usage, 2000) }))
      .filter((k) => k.titre && k.phrase)
    return { ok: true, propositions }
  } catch {
    return { ok: false, erreur: 'La réponse de l’IA n’a pas la forme attendue. Réessaie.' }
  }
}
