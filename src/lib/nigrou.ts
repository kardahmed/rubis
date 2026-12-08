import { aujourdhui } from './calculs'
import { appelerMeta } from './meta-api'
import { versUnitesMeta } from './meta-envoi'

// Nigrou, l'agent d'Ahmad : il lit, il répond, il exécute ses ordres sur Meta dans les droits réglés, et ses règles.
// Ce fichier ne dépend pas de la session : il sert au widget, à la page de Nigrou et à la lecture horaire.

export type Niveau = 'toujours' | 'confirmer' | 'bloque'
export type CleAction = 'lire' | 'pause' | 'relancer' | 'budget' | 'ciblage' | 'renommer' | 'creer' | 'publier' | 'supprimer' | 'datefin'
export const ACTIONS: { cle: CleAction; nom: string; aide: string; groupe: string; defaut: Niveau }[] = [
  { cle: 'lire', nom: 'Lire tes campagnes, tes pubs et leurs chiffres', aide: 'Pour répondre à tes questions et préparer un ordre.', groupe: 'Lire', defaut: 'toujours' },
  { cle: 'pause', nom: 'Mettre en pause', aide: 'Une campagne, un ad set ou une pub.', groupe: 'Modifier', defaut: 'confirmer' },
  { cle: 'relancer', nom: 'Relancer', aide: 'Remettre en diffusion ce qui est en pause.', groupe: 'Modifier', defaut: 'confirmer' },
  { cle: 'budget', nom: 'Changer un budget', aide: 'Par jour, d’un ad set ou d’une campagne.', groupe: 'Modifier', defaut: 'confirmer' },
  { cle: 'ciblage', nom: 'Changer un ciblage ou des emplacements', aide: 'Âge, lieu, audiences, Facebook, Instagram.', groupe: 'Modifier', defaut: 'confirmer' },
  { cle: 'renommer', nom: 'Renommer', aide: 'Selon ta règle de nommage.', groupe: 'Modifier', defaut: 'confirmer' },
  { cle: 'creer', nom: 'Créer une campagne, un ad set ou une pub', aide: 'Toujours en brouillon : rien ne diffuse.', groupe: 'Créer', defaut: 'confirmer' },
  { cle: 'publier', nom: 'Publier un brouillon', aide: 'C’est là que la dépense commence.', groupe: 'Créer', defaut: 'confirmer' },
  { cle: 'supprimer', nom: 'Supprimer ou archiver', aide: 'Une campagne supprimée ne revient pas.', groupe: 'Ce qui ne se rattrape pas', defaut: 'bloque' },
  { cle: 'datefin', nom: 'Mettre une date de fin ou une limite de diffusion', aide: 'Ta règle : c’est toi qui décides d’arrêter.', groupe: 'Ce qui ne se rattrape pas', defaut: 'bloque' },
]
export const NIVEAUX: [Niveau, string][] = [
  ['toujours', 'Toujours'],
  ['confirmer', 'Avec ta confirmation'],
  ['bloque', 'Bloqué'],
]
export const droitsDe = (brut: unknown): Record<CleAction, Niveau> => {
  const d = (brut ?? {}) as Record<string, string>
  return Object.fromEntries(ACTIONS.map((a) => [a.cle, (['toujours', 'confirmer', 'bloque'] as const).find((n) => n === d[a.cle]) ?? a.defaut])) as Record<CleAction, Niveau>
}
export const nomAction = (c: CleAction) => ACTIONS.find((a) => a.cle === c)?.nom ?? c

// ---------- Ce que Meta sait : les campagnes, ad sets et pubs lus, pour retrouver la cible d'un ordre ----------

export type Entite = { niveau: 'campagne' | 'adset' | 'ad'; id: string; nom: string; compte: string; statut: string; etat: string; campagne?: string; adset?: string; budget_jour?: number | null }
type Lecteur = { from: (t: string) => any } // eslint-disable-line @typescript-eslint/no-explicit-any

// « moi » : à donner avec le client d'administration (qui voit tout le monde) ; inutile avec la session.
const dmoi = (q: any, moi?: string) => (moi ? q.eq('user_id', moi) : q) // eslint-disable-line @typescript-eslint/no-explicit-any

export async function lireEntites(db: Lecteur, moi?: string): Promise<Entite[]> {
  const { data: comptes } = await dmoi(db.from('meta_comptes').select('id').eq('lu', true), moi)
  const ids = ((comptes ?? []) as { id: string }[]).map((c) => c.id)
  if (ids.length === 0) return []
  const lire = async (table: string, champs: string) => {
    const lignes: Record<string, unknown>[] = []
    for (let de = 0; de < 20000; de += 1000) {
      const { data } = await dmoi(db.from(table).select(champs).in('compte_id', ids), moi).order('id').range(de, de + 999)
      const page = (data ?? []) as Record<string, unknown>[]
      lignes.push(...page)
      if (page.length < 1000) break
    }
    return lignes
  }
  const [c, s, a] = await Promise.all([
    lire('meta_campagnes', 'id,nom,compte_id,statut,etat,budget_jour'),
    lire('meta_adsets', 'id,nom,compte_id,statut,etat,campagne_id,budget_jour'),
    lire('meta_ads', 'id,nom,compte_id,statut,etat,campagne_id,adset_id'),
  ])
  const nomC = new Map(c.map((x) => [String(x.id), String(x.nom)]))
  const nomS = new Map(s.map((x) => [String(x.id), String(x.nom)]))
  return [
    ...c.map((x) => ({ niveau: 'campagne' as const, id: String(x.id), nom: String(x.nom), compte: String(x.compte_id), statut: String(x.statut), etat: String(x.etat), budget_jour: x.budget_jour == null ? null : Number(x.budget_jour) })),
    ...s.map((x) => ({ niveau: 'adset' as const, id: String(x.id), nom: String(x.nom), compte: String(x.compte_id), statut: String(x.statut), etat: String(x.etat), campagne: nomC.get(String(x.campagne_id)), budget_jour: x.budget_jour == null ? null : Number(x.budget_jour) })),
    ...a.map((x) => ({ niveau: 'ad' as const, id: String(x.id), nom: String(x.nom), compte: String(x.compte_id), statut: String(x.statut), etat: String(x.etat), campagne: nomC.get(String(x.campagne_id)), adset: nomS.get(String(x.adset_id)) })),
  ]
}

const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

// La cible la plus probable d'un ordre : le nom le plus long contenu dans l'ordre, sinon le plus de mots en commun.
export function trouverCible(texte: string, entites: Entite[], niveau?: Entite['niveau']): Entite | null {
  const t = ` ${normal(texte)} `
  const pool = niveau ? entites.filter((e) => e.niveau === niveau) : entites
  const contenus = pool.filter((e) => normal(e.nom).length >= 4 && t.includes(` ${normal(e.nom)} `)).sort((a, b) => normal(b.nom).length - normal(a.nom).length)
  if (contenus.length) return contenus[0]
  const mots = new Set(normal(texte).split(' ').filter((m) => m.length >= 3))
  let meilleur: Entite | null = null
  let score = 0
  for (const e of pool) {
    const em = normal(e.nom).split(' ').filter((m) => m.length >= 3)
    if (em.length === 0) continue
    const communs = em.filter((m) => mots.has(m)).length
    const s = communs / em.length + communs * 0.05
    if (communs >= 2 && s > score) {
      score = s
      meilleur = e
    }
  }
  return score >= 0.5 ? meilleur : null
}

// ---------- Comprendre un ordre ----------

export type Intention = { genre: 'pause' | 'relancer' | 'budget' | 'renommer' | 'supprimer' | 'datefin' | 'question'; cible: string; montant?: number; nom?: string }

const ADRESSE_IA = `${process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'}/v1/messages`
const VERSION_IA = '2026-10-21'
const MODELE_IA = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5'
export const iaActive = () => Boolean(process.env.ANTHROPIC_API_KEY)

async function demanderIA(systeme: string, message: string, schema?: unknown, max = 900): Promise<string | null> {
  const cle = process.env.ANTHROPIC_API_KEY
  if (!cle) return null
  try {
    const r = await fetch(ADRESSE_IA, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cle}`, 'anthropic-version': VERSION_IA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODELE_IA, max_tokens: max, system: systeme, messages: [{ role: 'user', content: message }], ...(schema ? { output_config: { format: { type: 'json_schema', schema } } } : {}) }),
      signal: AbortSignal.timeout(40_000),
    })
    if (!r.ok) return null
    const corps = (await r.json()) as { content?: { type: string; text?: string }[] }
    return corps.content?.find((b) => b.type === 'text')?.text ?? null
  } catch {
    return null
  }
}

// Sans clé d'IA : les ordres simples se comprennent quand même (pause, relance, budget, suppression, date de fin).
function comprendreSansIA(texte: string): Intention {
  const t = normal(texte)
  const nombre = texte.replace(/\s/g, '').match(/(\d+(?:[.,]\d+)?)/)
  const montant = nombre ? Number(nombre[1].replace(',', '.')) : undefined
  if (/\b(supprim|archiv|efface)/.test(t)) return { genre: 'supprimer', cible: texte }
  if (/date de fin|fin au|fin le|limite de diffusion|jusqu au/.test(t)) return { genre: 'datefin', cible: texte }
  if (/\bbudget\b/.test(t) && montant) return { genre: 'budget', cible: texte, montant }
  if (/\b(relance|rallume|reactive|reprends|remets en diffusion|allume)/.test(t)) return { genre: 'relancer', cible: texte }
  if (/\b(pause|stoppe|stop|coupe|arrete|eteins)/.test(t)) return { genre: 'pause', cible: texte }
  if (/\brenomme/.test(t)) return { genre: 'renommer', cible: texte, nom: texte.split(/\ben\b|\bcomme\b|:/).pop()?.trim() }
  return { genre: 'question', cible: '' }
}

export async function comprendre(texte: string): Promise<Intention> {
  const schema = {
    type: 'object',
    additionalProperties: false,
    required: ['genre', 'cible', 'montant', 'nom'],
    properties: {
      genre: { type: 'string', enum: ['pause', 'relancer', 'budget', 'renommer', 'supprimer', 'datefin', 'question'] },
      cible: { type: 'string', description: 'Le nom de la campagne, de l’ad set ou de la pub visé, tel qu’écrit ; vide pour une question.' },
      montant: { type: 'number', description: 'Le nouveau budget par jour, dans la devise dite ; 0 sinon.' },
      nom: { type: 'string', description: 'Le nouveau nom pour un renommage ; vide sinon.' },
    },
  }
  const brut = await demanderIA(
    'Tu lis un message adressé à Nigrou, l’agent publicitaire d’Ahmad. Dis si c’est un ordre sur Meta (mettre en pause, relancer, changer un budget par jour, renommer, supprimer, mettre une date de fin) ou une question. Ne devine jamais un nom : recopie celui du message.',
    texte,
    schema,
    300,
  )
  if (brut)
    try {
      const j = JSON.parse(brut) as Intention & { montant: number }
      return { genre: j.genre, cible: j.cible || texte, montant: j.montant || undefined, nom: j.nom || undefined }
    } catch {}
  return comprendreSansIA(texte)
}

// Répondre à une question avec les chiffres lus chez Meta et le plan de Rubis. Sans clé d'IA, il le dit.
export async function repondre(question: string, contexte: string): Promise<{ texte: string; sources: string[] }> {
  if (!iaActive())
    return {
      texte: 'Pour répondre aux questions, il me faut la clé d’IA (ANTHROPIC_API_KEY) dans les variables de l’hébergement. En attendant, je comprends les ordres simples : « mets … en pause », « relance … », « budget de … à 20 $ ».',
      sources: [],
    }
  const texte = await demanderIA(
    `Tu es Nigrou, l’agent d’Ahmad (media buyer en Algérie). Tu réponds en français, tutoiement, court et direct, avec ses vrais chiffres ci-dessous et rien d’autre. Si les données ne suffisent pas, dis-le. N’invente jamais un chiffre. Termine par une ligne « Sources : » listant les données utilisées.\n\nDONNÉES (lues chez Meta et dans Rubis, ${aujourdhui()}) :\n${contexte}`,
    question,
    undefined,
    900,
  )
  if (!texte) return { texte: 'Je n’ai pas pu répondre (l’IA ne répond pas). Réessaie dans un instant.', sources: [] }
  const [corps, sources] = texte.split(/\n\s*Sources\s*:\s*/i)
  return { texte: corps.trim(), sources: sources ? sources.split(/[,;\n]/).map((s) => s.replace(/^[-•\s]+/, '').trim()).filter(Boolean).slice(0, 4) : [] }
}

// ---------- Exécuter sur Meta, et vérifier ----------

export type CarteOrdre = {
  type: 'ordre'
  action: CleAction
  cible: Entite
  avant: string
  apres: string
  budget?: { avant: number | null; apres: number; devise: string }
  nom?: string
  etat: 'attente' | 'fait' | 'annule' | 'erreur'
  message?: string
}

const lu = (s: string) => (s === 'ACTIVE' ? 'Active' : s === 'PAUSED' ? 'En pause' : s === 'ARCHIVED' ? 'Archivée' : s === 'DELETED' ? 'Supprimée' : s || '—')
export const diffusionLue = lu

export async function executer(jeton: string, carte: CarteOrdre, devise: string): Promise<{ ok: boolean; apres: string; message: string }> {
  const e = carte.cible
  try {
    if (carte.action === 'pause' || carte.action === 'relancer') {
      await appelerMeta(e.id, { status: carte.action === 'pause' ? 'PAUSED' : 'ACTIVE' }, { jeton, methode: 'POST' })
      const v = await appelerMeta<{ status?: string }>(e.id, { fields: 'status' }, { jeton })
      const attendu = carte.action === 'pause' ? 'PAUSED' : 'ACTIVE'
      return { ok: v.status === attendu, apres: lu(v.status ?? ''), message: v.status === attendu ? 'Vérifié sur Meta.' : `Meta dit encore « ${lu(v.status ?? '')} ».` }
    }
    if (carte.action === 'budget' && carte.budget) {
      await appelerMeta(e.id, { daily_budget: versUnitesMeta(carte.budget.apres, devise) }, { jeton, methode: 'POST' })
      const v = await appelerMeta<{ daily_budget?: string }>(e.id, { fields: 'daily_budget' }, { jeton })
      return { ok: Number(v.daily_budget) === versUnitesMeta(carte.budget.apres, devise), apres: `${carte.budget.apres} par jour`, message: 'Vérifié sur Meta.' }
    }
    if (carte.action === 'renommer' && carte.nom) {
      await appelerMeta(e.id, { name: carte.nom }, { jeton, methode: 'POST' })
      return { ok: true, apres: carte.nom, message: 'Fait sur Meta.' }
    }
    return { ok: false, apres: carte.avant, message: 'Cette action ne se fait pas encore depuis Nigrou.' }
  } catch (err) {
    return { ok: false, apres: carte.avant, message: err instanceof Error ? err.message : 'Meta ne répond pas.' }
  }
}

// ---------- Les règles ----------

export type Regle = { id: string; nom: string; genre: 'depense_jour' | 'sans_resultat' | 'cout_resultat'; seuil: number; jours: number; alors: 'pause' | 'prevenir'; active: boolean; declenchee_le: string | null }
export const GENRES_REGLE: { cle: Regle['genre']; nom: string; quand: (r: Pick<Regle, 'seuil' | 'jours'>) => string }[] = [
  { cle: 'depense_jour', nom: 'Dépense anormale', quand: (r) => `une campagne reliée à un bon de commande dépense plus de ${r.seuil} % de son vrai budget en une journée` },
  { cle: 'sans_resultat', nom: 'Dépense sans résultat', quand: (r) => `une campagne dépense ${r.seuil} $ ou plus sur ${r.jours} jour${r.jours > 1 ? 's' : ''} sans aucun résultat` },
  { cle: 'cout_resultat', nom: 'Résultat trop cher', quand: (r) => `le coût par résultat d’une campagne dépasse ${r.seuil} $ sur ${r.jours} jour${r.jours > 1 ? 's' : ''}` },
]
export const phraseRegle = (r: Pick<Regle, 'genre' | 'seuil' | 'jours' | 'alors'>) =>
  `Quand ${GENRES_REGLE.find((g) => g.cle === r.genre)?.quand(r) ?? ''}, ${r.alors === 'pause' ? 'il la met en pause, puis te prévient' : 'il te prévient'}.`

type JourCampagne = { campagne_id: string; jour: string; dollars: number; resultats: number }

// Ce qu'une règle déclenche sur des jours donnés : une liste de (campagne, jour, explication).
export function declenchements(r: Pick<Regle, 'genre' | 'seuil' | 'jours'>, jours: JourCampagne[], budgets: Map<string, number>, seulement?: string): { campagne: string; jour: string; pourquoi: string }[] {
  const parCampagne = new Map<string, JourCampagne[]>()
  for (const j of jours) parCampagne.set(j.campagne_id, [...(parCampagne.get(j.campagne_id) ?? []), j])
  const sortie: { campagne: string; jour: string; pourquoi: string }[] = []
  for (const [c, liste] of parCampagne) {
    const tries = liste.sort((a, b) => a.jour.localeCompare(b.jour))
    for (let i = 0; i < tries.length; i++) {
      const j = tries[i]
      if (seulement && j.jour !== seulement) continue
      if (r.genre === 'depense_jour') {
        const b = budgets.get(c)
        if (b && b > 0 && j.dollars > (b * r.seuil) / 100) sortie.push({ campagne: c, jour: j.jour, pourquoi: `${j.dollars.toFixed(2)} $ dépensés ce jour-là, soit ${((j.dollars / b) * 100).toFixed(1)} % de son vrai budget de ${b.toFixed(2)} $.` })
      } else {
        const fenetre = tries.filter((x) => x.jour <= j.jour && x.jour > new Date(Date.parse(`${j.jour}T00:00:00Z`) - r.jours * 86400000).toISOString().slice(0, 10))
        const d = fenetre.reduce((s, x) => s + x.dollars, 0)
        const res = fenetre.reduce((s, x) => s + x.resultats, 0)
        if (r.genre === 'sans_resultat' && d >= r.seuil && res === 0) sortie.push({ campagne: c, jour: j.jour, pourquoi: `${d.toFixed(2)} $ dépensés sur ${r.jours} jour${r.jours > 1 ? 's' : ''} sans aucun résultat.` })
        if (r.genre === 'cout_resultat' && res > 0 && d / res > r.seuil) sortie.push({ campagne: c, jour: j.jour, pourquoi: `${(d / res).toFixed(2)} $ par résultat sur ${r.jours} jour${r.jours > 1 ? 's' : ''} (${res} résultats pour ${d.toFixed(2)} $).` })
      }
    }
  }
  return sortie
}

// Les dépenses par campagne et par jour, en dollars (taux de chaque jour), sur les N derniers jours.
export async function joursRecents(db: Lecteur, nbJours: number, moi?: string): Promise<JourCampagne[]> {
  const depuis = new Date(Date.now() - nbJours * 86400000).toISOString().slice(0, 10)
  const { data: comptes } = await dmoi(db.from('meta_comptes').select('id,devise').eq('lu', true), moi)
  const devises = new Map(((comptes ?? []) as { id: string; devise: string }[]).map((c) => [c.id, c.devise]))
  if (devises.size === 0) return []
  const lignes: { campagne_id: string; compte_id: string; jour: string; depense: number; resultats: number | null }[] = []
  for (let de = 0; de < 50000; de += 1000) {
    const { data } = await dmoi(db.from('meta_jours').select('campagne_id,compte_id,jour,depense,resultats').in('compte_id', [...devises.keys()]).gte('jour', depuis), moi).order('ad_id').order('jour').range(de, de + 999)
    const page = (data ?? []) as typeof lignes
    lignes.push(...page)
    if (page.length < 1000) break
  }
  const autres = [...new Set([...devises.values()].filter((d) => d !== 'USD'))]
  const { data: taux } = autres.length ? await db.from('meta_taux').select('devise,jour,valeur_dollar').in('devise', autres).gte('jour', new Date(Date.now() - (nbJours + 15) * 86400000).toISOString().slice(0, 10)).order('jour') : { data: [] }
  const { data: miens } = autres.length ? await dmoi(db.from('meta_taux_periodes').select('devise,depuis,valeur_dollar').in('devise', autres), moi).order('depuis') : { data: [] }
  const tauxDu = (d: string, jour: string) => {
    const p = ((miens ?? []) as { devise: string; depuis: string; valeur_dollar: number }[]).filter((t) => t.devise === d && t.depuis <= jour).pop()
    if (p) return Number(p.valeur_dollar)
    const m = ((taux ?? []) as { devise: string; jour: string; valeur_dollar: number }[]).filter((t) => t.devise === d && t.jour <= jour).pop()
    return m ? Number(m.valeur_dollar) : 0
  }
  const cumul = new Map<string, JourCampagne>()
  for (const l of lignes) {
    const d = devises.get(l.compte_id) ?? 'USD'
    const k = `${l.campagne_id}|${l.jour}`
    const c = cumul.get(k) ?? { campagne_id: l.campagne_id, jour: l.jour, dollars: 0, resultats: 0 }
    c.dollars += Number(l.depense) * (d === 'USD' ? 1 : tauxDu(d, l.jour))
    c.resultats += Number(l.resultats ?? 0)
    cumul.set(k, c)
  }
  return [...cumul.values()]
}
