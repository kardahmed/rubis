// Lecture automatique d'un document photographié : chèque, document d'un client, carte d'auto-entrepreneur.
// Elle demande une clé d'API Claude dans la variable d'environnement ANTHROPIC_API_KEY (jamais dans git).
// Sans cette clé, l'application fonctionne normalement : les images se joignent, les champs se remplissent à la main.
import { connection } from 'next/server'
import { estDate } from './calculs'

export type GenreLecture = 'cheque' | 'client' | 'carte'

// `cadre` : où se trouve le chèque sur la photo, en millièmes de la largeur et de la hauteur.
// `rotation` : quart de tour à appliquer, dans le sens des aiguilles d'une montre, pour le lire à l'endroit.
export type Cadre = { gauche: number; haut: number; droite: number; bas: number }
export type ChampsCheque = { numero: string; banque: string; montant: number; date: string; tireur: string; agence: string; cadre: Cadre | null; rotation: 0 | 90 | 180 | 270 }
export type ChampsClient = {
  nom: string
  nif: string
  nis: string
  rc: string
  article_imposition: string
  adresse: string
  contact: string
  telephone: string
  email: string
}
export type ChampsCarte = {
  nom: string
  carte_numero: string
  carte_valide: string
  adresse: string
  nif: string
  activites: { nom: string; code: string }[]
}
export type ChampsLus = ChampsCheque | ChampsClient | ChampsCarte

const ADRESSE = `${process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'}/v1/messages`
const VERSION = '2026-10-21'
const MODELE = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5'

// À lire au moment de la requête : la clé peut être posée chez l'hébergeur après la construction du site.
export async function lectureActive() {
  await connection()
  return Boolean(process.env.ANTHROPIC_API_KEY)
}

const texte = { type: 'string' } as const
const objet = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
})

const REGLES =
  'Relève uniquement ce qui est écrit sur le document. Quand une information manque ou reste illisible, rends une chaîne vide (0 pour un montant) : ne devine rien. ' +
  'Les dates sont au format AAAA-MM-JJ. Quand un texte figure en arabe et en français, garde la version française.'

const DEMANDES: Record<GenreLecture, { consigne: string; schema: unknown }> = {
  cheque: {
    consigne:
      'Ce document est la photo d’un chèque bancaire algérien, souvent posé sur une table ou sur une feuille. ' +
      'Relève le numéro du chèque (les chiffres après « Chèque N° », sans la série), le nom de la banque tel qu’il est imprimé en français (par exemple « Al Salam Bank »), ' +
      'le montant en chiffres (un entier en dinars, sans les centimes ; vérifie-le avec le montant en lettres), la date d’émission, ' +
      'le tireur (le titulaire du compte, imprimé sous le numéro de compte, par exemple « SARL INNOVIM ») et l’agence (par exemple « Chlef 201 »). ' +
      'Donne aussi le cadre du chèque seul sur la photo, sans la table ni la feuille autour : gauche, haut, droite et bas en millièmes de la largeur et de la hauteur de la photo (0 à 1000, origine en haut à gauche). ' +
      'Donne enfin la rotation à appliquer à la photo, dans le sens des aiguilles d’une montre, pour que le texte du chèque se lise à l’endroit : 0, 90, 180 ou 270. ' +
      REGLES,
    schema: objet({
      numero: texte,
      banque: texte,
      montant: { type: 'integer' },
      date: texte,
      tireur: texte,
      agence: texte,
      cadre: objet({ gauche: { type: 'integer' }, haut: { type: 'integer' }, droite: { type: 'integer' }, bas: { type: 'integer' } }),
      rotation: { type: 'integer', enum: [0, 90, 180, 270] },
    }),
  },
  client: {
    consigne:
      'Ce document appartient à une entreprise ou à un particulier en Algérie : carte fiscale, registre du commerce, en-tête, cachet ou carte de visite. ' +
      'Relève le nom ou la raison sociale, le NIF (numéro d’identification fiscale), le NIS (numéro d’identification statistique), le numéro du registre du commerce (RC), ' +
      'l’article d’imposition, l’adresse, le nom de la personne à contacter, le téléphone et l’e-mail. ' +
      REGLES,
    schema: objet({ nom: texte, nif: texte, nis: texte, rc: texte, article_imposition: texte, adresse: texte, contact: texte, telephone: texte, email: texte }),
  },
  carte: {
    consigne:
      'Ce document est une carte d’auto-entrepreneur algérienne. Relève le nom et le prénom du titulaire, le numéro de la carte, sa date de fin de validité, ' +
      'l’adresse du lieu d’activité, le NIF s’il figure, et la liste des activités dans l’ordre de la carte, chacune avec son intitulé et son code. ' +
      REGLES,
    schema: objet({
      nom: texte,
      carte_numero: texte,
      carte_valide: texte,
      adresse: texte,
      nif: texte,
      activites: { type: 'array', items: objet({ nom: texte, code: texte }) },
    }),
  },
}

const court = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const jour = (v: unknown) => {
  const d = court(v, 10)
  return estDate(d) ? d : ''
}

// Ne garde que les champs attendus, bornés : la réponse de l'IA n'est jamais reprise telle quelle.
export function nettoyer(genre: GenreLecture, brut: unknown): ChampsLus {
  const r = (brut && typeof brut === 'object' ? brut : {}) as Record<string, unknown>
  if (genre === 'cheque') {
    const montant = typeof r.montant === 'number' && Number.isFinite(r.montant) ? Math.round(r.montant) : 0
    const c = (r.cadre && typeof r.cadre === 'object' ? r.cadre : {}) as Record<string, unknown>
    const borne = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1000, Math.max(0, Math.round(v))) : -1)
    const [g, h, d, b] = [borne(c.gauche), borne(c.haut), borne(c.droite), borne(c.bas)]
    // Un cadre trop petit ou incohérent est ignoré : la photo est gardée entière.
    const cadre = g >= 0 && h >= 0 && d - g >= 150 && b - h >= 80 ? { gauche: g, haut: h, droite: d, bas: b } : null
    const rotation = ([0, 90, 180, 270] as const).find((x) => x === r.rotation) ?? 0
    return {
      numero: court(r.numero, 40),
      banque: court(r.banque, 120),
      montant: montant > 0 && montant <= 2_000_000_000 ? montant : 0,
      date: jour(r.date),
      tireur: court(r.tireur, 160),
      agence: court(r.agence, 80),
      cadre,
      rotation,
    }
  }
  if (genre === 'client') {
    return {
      nom: court(r.nom, 160),
      nif: court(r.nif, 40),
      nis: court(r.nis, 40),
      rc: court(r.rc, 60),
      article_imposition: court(r.article_imposition, 40),
      adresse: court(r.adresse, 240),
      contact: court(r.contact, 120),
      telephone: court(r.telephone, 40),
      email: court(r.email, 160),
    }
  }
  const activites = (Array.isArray(r.activites) ? r.activites : [])
    .slice(0, 20)
    .map((a) => {
      const x = (a && typeof a === 'object' ? a : {}) as Record<string, unknown>
      return { nom: court(x.nom, 160), code: court(x.code, 12) }
    })
    .filter((a) => a.nom)
  return {
    nom: court(r.nom, 160),
    carte_numero: court(r.carte_numero, 40),
    carte_valide: jour(r.carte_valide),
    adresse: court(r.adresse, 240),
    nif: court(r.nif, 40),
    activites,
  }
}

const CADRE = {
  consigne:
    'Cette photo montre un chèque bancaire, souvent posé sur une feuille blanche ou sur une table. ' +
    'Donne le cadre du chèque seul, au plus près de ses bords imprimés : sans la feuille blanche, sans la table, sans rien autour. ' +
    'Gauche, haut, droite et bas en millièmes de la largeur et de la hauteur de la photo (0 à 1000, origine en haut à gauche). ' +
    'Donne aussi la rotation à appliquer, dans le sens des aiguilles d’une montre, pour que le texte du chèque se lise à l’endroit : 0, 90, 180 ou 270.',
  schema: objet({
    cadre: objet({ gauche: { type: 'integer' }, haut: { type: 'integer' }, droite: { type: 'integer' }, bas: { type: 'integer' } }),
    rotation: { type: 'integer', enum: [0, 90, 180, 270] },
  }),
}

// Où est le chèque sur la photo, et comment le remettre à l'endroit. null si la lecture n'a pas abouti.
export async function cadrerCheque(octets: Uint8Array, type: string): Promise<Pick<ChampsCheque, 'cadre' | 'rotation'> | null> {
  const brut = await demander(CADRE.consigne, CADRE.schema, octets, type)
  if (!brut) return null
  const { cadre, rotation } = nettoyer('cheque', brut) as ChampsCheque
  return { cadre, rotation }
}

// Envoie l'image ou le PDF à l'IA et rend les champs lus, ou null si la lecture n'a pas abouti.
export async function lireDocument(genre: GenreLecture, octets: Uint8Array, type: string): Promise<ChampsLus | null> {
  const demande = DEMANDES[genre]
  const brut = await demander(demande.consigne, demande.schema, octets, type)
  return brut ? nettoyer(genre, brut) : null
}

async function demander(consigne: string, schema: unknown, octets: Uint8Array, type: string): Promise<unknown | null> {
  const cle = process.env.ANTHROPIC_API_KEY
  if (!cle) return null
  const source = { type: 'base64', media_type: type, data: Buffer.from(octets).toString('base64') }
  try {
    const reponse = await fetch(ADRESSE, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cle}`, 'anthropic-version': VERSION, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODELE,
        max_tokens: 2000,
        messages: [{ role: 'user', content: [type === 'application/pdf' ? { type: 'document', source } : { type: 'image', source }, { type: 'text', text: consigne }] }],
        output_config: { format: { type: 'json_schema', schema } },
      }),
      signal: AbortSignal.timeout(40_000),
    })
    if (!reponse.ok) return null
    const corps = (await reponse.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] }
    if (corps.stop_reason !== 'end_turn') return null
    const json = corps.content?.find((b) => b.type === 'text')?.text
    return json ? JSON.parse(json) : null
  } catch {
    return null
  }
}
