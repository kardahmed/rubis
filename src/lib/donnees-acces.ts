import type { SupabaseClient } from '@supabase/supabase-js'
import type { Partenaires } from './acces'
import { ELEMENTS, JETON, creneaux, fini, lirePage, type AgenceLien, type Element, type Lien } from './acces-clients'
import { aujourdhui } from './calculs'
import { estIdentifiant, lireClient, lireEspace, lireGroupe, listerClientsDuGroupe, listerGroupes } from './donnees'
import { jetonMeta, noterEchecMeta } from './donnees-meta'
import { ErreurMeta, appelerMeta, lireComptesMeta, toutMeta } from './meta-api'
import { metaPret } from './meta-cle'
import { adminClient, adminPret } from './supabase/admin'
import { createClient } from './supabase/server'
import type { Client } from './types'

// Accès des clients : lecture, écriture et vérification. Le lien du client n'a pas de compte : le serveur vérifie son
// jeton, puis n'écrit que dans les lignes de ce client.

const LIEN = 'client_id,jeton,message,etape,bm,infos,blocage,blocage_detail,capture,appel_le,cree_le,envoye_le,relance_le,ouvert_le,vu_le,verifie_le'
const ELEMENT = 'client_id,plateforme,element,compte,nom,demande_le,fait_le,recu_le,sans,auto'
type Base = Pick<SupabaseClient, 'from'>

export type AccesClient = { lien: Lien; elements: Element[]; client: { id: string; nom: string; contact: string; telephone: string; email: string } }

// Les accès sont ceux du groupe, pas d'une de ses sociétés (demandé le 01/01/2027) : un seul lien pour toutes. Il est porté par
// une société du groupe : celle qui a déjà le lien, sinon celle de son espace, sinon la première. Un client sans groupe : lui.
// « nom » : le groupe ; le contact, le téléphone et l'e-mail viennent de la première société qui les a.
export type FicheAcces = { client: Client; groupe: string | null; nom: string; contact: string; telephone: string; email: string }
export async function ficheAcces(clientId: string): Promise<FicheAcces | null> {
  const demande = await lireClient(clientId)
  if (!demande) return null
  const [groupe, societes] = demande.groupe_id ? await Promise.all([lireGroupe(demande.groupe_id), listerClientsDuGroupe(demande.groupe_id)]) : [null, []]
  const miennes = societes.filter((s) => !s.agence_id && !s.en_llc)
  if (!groupe || !miennes.length) return { client: demande, groupe: null, nom: demande.nom, contact: demande.contact, telephone: demande.telephone, email: demande.email }
  const supabase = await createClient()
  const [{ data }, espace] = await Promise.all([supabase.from('acces_liens').select('client_id').in('client_id', miennes.map((s) => s.id)).order('cree_le').limit(1), lireEspace(demande.id)])
  const porte = (data?.[0] as { client_id: string } | undefined)?.client_id ?? espace?.client_id
  const client = miennes.find((s) => s.id === porte) ?? miennes[0]
  const premier = (cle: 'contact' | 'telephone' | 'email') => [client, ...miennes].map((s) => s[cle]).find(Boolean) ?? ''
  return { client, groupe: groupe.id, nom: groupe.nom, contact: premier('contact'), telephone: premier('telephone'), email: premier('email') }
}

// Tous mes liens, du plus récent au plus ancien.
export async function listerAccesClients(): Promise<AccesClient[]> {
  const supabase = await createClient()
  const [l, e, groupes, soeurs] = await Promise.all([
    supabase.from('acces_liens').select(`${LIEN},clients(id,nom,contact,telephone,email,groupe_id)`).order('cree_le', { ascending: false }),
    supabase.from('acces_elements').select(ELEMENT),
    listerGroupes(),
    supabase.from('clients').select('groupe_id,contact,telephone,email').not('groupe_id', 'is', null).order('nom'),
  ])
  if (l.error) throw new Error(`Lecture des accès : ${l.error.message}`)
  if (e.error) throw new Error(`Lecture des accès : ${e.error.message}`)
  const elements = e.data as (Element & { client_id: string })[]
  const societes = (soeurs.data ?? []) as { groupe_id: string; contact: string; telephone: string; email: string }[]
  const auGroupe = ({ groupe_id, ...c }: AccesClient['client'] & { groupe_id: string | null }): AccesClient['client'] => {
    const g = groupes.find((x) => x.id === groupe_id)
    if (!g) return c
    const premier = (cle: 'contact' | 'telephone' | 'email') => c[cle] || (societes.find((s) => s.groupe_id === g.id && s[cle])?.[cle] ?? '')
    return { id: c.id, nom: g.nom, contact: premier('contact'), telephone: premier('telephone'), email: premier('email') }
  }
  return (l.data as unknown as (Lien & { clients: AccesClient['client'] & { groupe_id: string | null } })[]).map(({ clients, ...lien }) => ({ lien, client: auGroupe(clients), elements: elements.filter((x) => x.client_id === lien.client_id) }))
}

export async function lireAccesClient(clientId: string): Promise<{ lien: Lien | null; elements: Element[]; journal: { le: string; texte: string }[] }> {
  if (!estIdentifiant(clientId)) return { lien: null, elements: [], journal: [] }
  const supabase = await createClient()
  const [l, e, j] = await Promise.all([
    supabase.from('acces_liens').select(LIEN).eq('client_id', clientId).maybeSingle(),
    supabase.from('acces_elements').select(ELEMENT).eq('client_id', clientId),
    supabase.from('acces_journal').select('le,texte').eq('client_id', clientId).order('le', { ascending: false }).limit(60),
  ])
  if (l.error || e.error || j.error) throw new Error(`Lecture des accès : ${(l.error ?? e.error ?? j.error)?.message}`)
  return { lien: l.data as Lien | null, elements: e.data as Element[], journal: j.data as { le: string; texte: string }[] }
}

// ---------- Le lien ouvert par le client ----------

export type AccesOuvert = {
  lien: Lien & { demandes: number }
  elements: Element[]
  client: { id: string; nom: string; user_id: string; contact: string }
  agence: { nom: string; telephone: string; email: string; partenaires: Partenaires }
  espace: boolean
}

// Ce que le jeton ouvre, ou rien. Réservé au serveur : rien d'ici ne part tel quel au navigateur.
export async function ouvrirAcces(jeton: unknown): Promise<AccesOuvert | null> {
  if (typeof jeton !== 'string' || !JETON.test(jeton) || !adminPret()) return null
  const db = adminClient()
  const { data } = await db.from('acces_liens').select(`${LIEN},demandes,clients(id,nom,user_id,contact)`).eq('jeton', jeton).maybeSingle()
  if (!data) return null
  const { clients, ...lien } = data as unknown as Lien & { demandes: number; clients: AccesOuvert['client'] }
  const [e, s] = await Promise.all([
    db.from('acces_elements').select(ELEMENT).eq('client_id', lien.client_id),
    db.from('espaces').select('client_id').eq('client_id', lien.client_id).maybeSingle(),
  ])
  if (e.error) return null
  const profil: Partial<AccesOuvert['agence']> = lien.infos.agence ?? {}
  return {
    lien,
    elements: e.data as Element[],
    client: { ...clients, nom: lien.infos.nom || clients.nom },
    agence: { nom: profil.nom ?? '', telephone: profil.telephone ?? '', email: profil.email ?? '', partenaires: profil.partenaires ?? {} },
    espace: Boolean(s.data),
  }
}

export async function noterAcces(db: Base, clientId: string, texte: string) {
  await db.from('acces_journal').insert({ client_id: clientId, texte: texte.slice(0, 300) })
}

// Une plateforme est reçue quand tout ce qui y est demandé l'est : « Accès reçu » (fiche, espace du client, agence) suit.
export async function majPlateformes(db: Base, clientId: string) {
  const [e, p] = await Promise.all([
    db.from('acces_elements').select('plateforme,fait_le,recu_le,sans').eq('client_id', clientId),
    db.from('acces_plateformes').select('plateforme,fait_le,recu_le').eq('client_id', clientId),
  ])
  if (e.error || p.error) return
  const elements = e.data as Pick<Element, 'plateforme' | 'fait_le' | 'recu_le' | 'sans'>[]
  const avant = p.data as { plateforme: string; fait_le: string | null; recu_le: string | null }[]
  for (const plateforme of new Set(elements.map((x) => x.plateforme))) {
    const siens = elements.filter((x) => x.plateforme === plateforme)
    const du = avant.find((x) => x.plateforme === plateforme)
    const recu_le = siens.every(fini) ? (siens.map((x) => x.recu_le ?? '').sort().at(-1) || aujourdhui()) : null
    const fait_le = du?.fait_le ?? (siens.every((x) => fini(x) || x.fait_le) ? aujourdhui() : null)
    if ((du?.recu_le ?? null) === recu_le && (du?.fait_le ?? null) === fait_le) continue
    await db.from('acces_plateformes').upsert({ client_id: clientId, plateforme, fait_le, recu_le }, { onConflict: 'client_id,plateforme' })
  }
}

// Mes coordonnées changent dans « Mes informations » : les liens déjà envoyés les suivent.
export async function majAgence(db: Base, agence: AgenceLien) {
  const { data } = await db.from('acces_liens').select('client_id,infos')
  for (const l of (data ?? []) as Pick<Lien, 'client_id' | 'infos'>[]) await db.from('acces_liens').update({ infos: { ...l.infos, agence } }).eq('client_id', l.client_id)
}
export const agenceDe = (p: AgenceLien): AgenceLien => ({ nom: p.nom, telephone: p.telephone, email: p.email, partenaires: p.partenaires })

// ---------- La vérification ----------

// Ce que mon Business Manager et mon profil voient chez Meta, à l'instant.
type VuMeta = {
  pages: { id: string; nom: string; adresse: string; instagram: string }[]
  comptes: { id: string; nom: string; bm: string }[]
  pixels: { id: string; nom: string; bm: string; vu: string }[]
}
const s = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '')
type Brut = Record<string, unknown> & { business?: { id?: unknown }; owner_business?: { id?: unknown }; instagram_business_account?: { username?: unknown; id?: unknown } }

async function voirMeta(jeton: string, bm: string): Promise<VuMeta> {
  // Une liste refusée reste vide ; un jeton mort ou une limite de Meta arrête tout.
  const refusees = new Set<string>()
  const lire = (chemin: string, fields: string) =>
    toutMeta<Brut>(chemin, { fields, limit: 200 }, jeton, 2000, 20000).catch((e) => {
      if (e instanceof ErreurMeta && (e.genre === 'jeton' || e.genre === 'limite')) throw e
      refusees.add(chemin)
      return [] as Brut[]
    })
  // L'accès attendu est celui de mon Business Manager : ce que seul mon profil voit ne suffit pas (01/01/2027). Mon profil ne
  // sert que si Meta refuse de lire les listes du Business Manager, ou s'il n'est pas renseigné.
  const chemins = bm ? [`${bm}/client_pages`, `${bm}/owned_pages`] : ['me/accounts']
  const pages = new Map<string, VuMeta['pages'][number]>()
  for (const c of chemins) {
    const lues = await lire(c, 'id,name,username')
    if (bm && refusees.has(c) && !chemins.includes('me/accounts')) chemins.push('me/accounts')
    for (const p of lues) {
      const id = s(p.id)
      if (/^\d+$/.test(id)) pages.set(id, { id, nom: s(p.name), adresse: s(p.username).toLowerCase(), instagram: pages.get(id)?.instagram ?? '' })
    }
    // Instagram se lit à part : refusé sur une seule page, il ferait refuser toute la liste.
    for (const p of await lire(c, 'id,instagram_business_account{id,username}')) {
      const du = pages.get(s(p.id))
      if (du && p.instagram_business_account) du.instagram = s(p.instagram_business_account.username) || s(p.instagram_business_account.id)
    }
  }
  const comptes = new Map<string, VuMeta['comptes'][number]>()
  const aretes = bm ? [`${bm}/client_ad_accounts`, `${bm}/owned_ad_accounts`] : []
  for (const arete of aretes) for (const c of await lire(arete, 'account_id,name,business')) if (s(c.account_id)) comptes.set(s(c.account_id), { id: s(c.account_id), nom: s(c.name), bm: s(c.business?.id) })
  if (!bm || aretes.some((x) => refusees.has(x))) for (const c of await lireComptesMeta(jeton)) if (!comptes.has(c.id)) comptes.set(c.id, { id: c.id, nom: c.nom, bm: c.bm_id })
  const pixels = bm ? (await lire(`${bm}/client_pixels`, 'id,name,last_fired_time,owner_business')).map((x) => ({ id: s(x.id), nom: s(x.name), bm: s(x.owner_business?.id), vu: s(x.last_fired_time) })) : []
  return { pages: [...pages.values()], comptes: [...comptes.values()], pixels }
}

type AVerifier = { client_id: string; user_id: string; bm: string; infos: Lien['infos']; elements: Element[] }

// Les accès de ces clients (d'un même propriétaire), comparés à ce que Meta et TikTok donnent. Un accès trouvé passe
// « Reçu » ; un accès qui ne se voit pas n'est jamais retiré. Rend le nombre d'accès trouvés.
async function verifier(db: Base, moi: string, liste: AVerifier[]): Promise<number> {
  const ouverts = (x: AVerifier, p: string) => x.elements.filter((e) => e.plateforme === p && !fini(e))
  let trouves = 0
  let vu: VuMeta | null = null
  if (metaPret() && liste.some((x) => ouverts(x, 'Meta').length)) {
    const jeton = await jetonMeta(moi)
    if (jeton) vu = await voirMeta(jeton, liste[0].bm)
  }
  const { data: tk } = liste.some((x) => ouverts(x, 'TikTok').length) ? await db.from('tiktok_comptes').select('id,nom').eq('user_id', moi) : { data: [] }
  const tiktok = (tk ?? []) as { id: string; nom: string }[]
  for (const x of liste) {
    const recus: { e: Element; compte: string; nom: string }[] = []
    let infos = x.infos
    if (vu) {
      const de = (n: string) => x.elements.find((e) => e.plateforme === 'Meta' && e.element === n)
      // La page et le compte pub : ceux que le client a donnés. Instagram vient avec sa page ; le pixel, avec le propriétaire du compte pub.
      const cle = (de('page')?.compte || de('instagram')?.compte || '').toLowerCase()
      const page = cle ? vu.pages.find((p) => p.id === cle || (p.adresse && p.adresse === cle)) : undefined
      const numero = de('compte')?.compte ?? ''
      const compte = numero ? vu.comptes.find((c) => c.id === numero) : undefined
      const pixel = compte?.bm && compte.bm !== x.bm ? vu.pixels.find((p) => p.bm === compte.bm) : undefined
      for (const e of ouverts(x, 'Meta')) {
        if (e.element === 'page' && page) recus.push({ e, compte: page.id, nom: page.nom })
        if (e.element === 'instagram' && page?.instagram) recus.push({ e, compte: page.id, nom: `@${page.instagram}` })
        if (e.element === 'compte' && compte) recus.push({ e, compte: compte.id, nom: compte.nom })
        if (e.element === 'pixel' && pixel) recus.push({ e, compte: pixel.id, nom: pixel.nom })
      }
      const sien = pixel ?? vu.pixels.find((p) => p.id === de('pixel')?.compte)
      if (sien?.vu) infos = { ...infos, pixel_vu: sien.vu }
    }
    for (const e of ouverts(x, 'TikTok')) {
      const c = e.element === 'compte' && e.compte ? tiktok.find((t) => t.id === e.compte) : undefined
      if (c) recus.push({ e, compte: c.id, nom: c.nom })
    }
    for (const r of recus) {
      const { error } = await db
        .from('acces_elements')
        .update({ recu_le: aujourdhui(), auto: true, compte: r.compte.slice(0, 120), nom: r.nom.slice(0, 200) })
        .match({ client_id: x.client_id, plateforme: r.e.plateforme, element: r.e.element })
      if (error) continue
      trouves++
      await noterAcces(db, x.client_id, `${ELEMENTS[r.e.plateforme]?.find(([n]) => n === r.e.element)?.[1] ?? 'Accès'} ${r.e.plateforme} reçu, vérifié par Rubis`)
    }
    await db.from('acces_liens').update({ verifie_le: new Date().toISOString(), ...(infos === x.infos ? {} : { infos }), ...(recus.length ? { blocage: '', blocage_detail: '' } : {}) }).eq('client_id', x.client_id)
    if (recus.length) await majPlateformes(db, x.client_id)
  }
  return trouves
}

const LU = `client_id,infos,clients!inner(user_id)`
async function aVerifier(db: Base, filtre: { client?: string }): Promise<AVerifier[]> {
  let q = db.from('acces_liens').select(LU)
  // Sans client précis, la vérification qui part toute seule : les liens vivants des trente derniers jours, pas relus depuis dix minutes.
  if (filtre.client) q = q.eq('client_id', filtre.client)
  else {
    const mois = new Date(Date.now() - 30 * 86_400_000).toISOString()
    const dix = new Date(Date.now() - 9.5 * 60_000).toISOString()
    q = q.or(`cree_le.gte.${mois},vu_le.gte.${mois}`).or(`verifie_le.is.null,verifie_le.lte.${dix}`)
  }
  const { data, error } = await q
  if (error || !data?.length) return []
  const liens = data as unknown as { client_id: string; infos: Lien['infos']; clients: { user_id: string } }[]
  const e = await db.from('acces_elements').select(ELEMENT).in('client_id', liens.map((l) => l.client_id))
  if (e.error) return []
  const elements = e.data as (Element & { client_id: string })[]
  return liens.map((l) => ({
    client_id: l.client_id,
    user_id: l.clients.user_id,
    infos: l.infos,
    bm: bmDe(l.infos.agence?.partenaires),
    elements: elements.filter((x) => x.client_id === l.client_id),
  }))
}
export const bmDe = (p: Partenaires | null | undefined) => {
  const id = (p?.Meta?.id ?? '').replace(/\s/g, '')
  return /^\d{5,32}$/.test(id) ? id : ''
}

// Un client, à l'instant (« Vérifier maintenant », « C'est fait, vérifier »). Réservé au serveur, une fois le droit vérifié.
export async function verifierClient(clientId: string): Promise<number> {
  if (!adminPret()) return 0
  const db = adminClient()
  const [x] = await aVerifier(db, { client: clientId })
  return x ? verifier(db, x.user_id, [x]) : 0
}

// La tâche planifiée : tous les clients qui ont encore un accès à donner.
export async function verifierTousLesAcces() {
  if (!adminPret()) return
  const db = adminClient()
  const liste = (await aVerifier(db, {})).filter((x) => x.elements.some((e) => !fini(e)))
  for (const moi of new Set(liste.map((x) => x.user_id))) await verifier(db, moi, liste.filter((x) => x.user_id === moi))
}

// ---------- La demande d'accès chez Meta ----------

// Un lien « facebook.com/share/… » suivi jusqu'à la page, sans jamais sortir de facebook.com. Rien si Facebook ne répond pas.
export async function suivrePartage(chemin: string): Promise<string | null> {
  let url = new URL(`https://www.facebook.com/${chemin}`)
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0' } }).catch(() => null)
    const vers = r?.headers.get('location')
    if (!vers) return null
    url = new URL(vers, url)
    if (url.protocol !== 'https:' || !/(^|\.)facebook\.com$/.test(url.hostname)) return null
    // Facebook peut demander de se connecter : l'adresse voulue est alors dans « next ».
    const voulue = url.pathname.startsWith('/login') ? url.searchParams.get('next') : url.href
    if (voulue && !voulue.includes('/share/') && lirePage(voulue)) return voulue
  }
  return null
}

export type Envoi = { page: { id: string; nom: string } | null; envoyees: string[]; bm_nom: string }

// Le client vient de donner sa page et son compte pub : Rubis demande l'accès à Meta, au nom de mon Business Manager.
// Meta peut refuser : rien n'est perdu, le client partage alors lui-même, avec le numéro de l'agence.
export async function demanderChezMeta(o: AccesOuvert, saisie: { page: string; compte: string }): Promise<Envoi> {
  const rien: Envoi = { page: null, envoyees: [], bm_nom: '' }
  const bm = bmDe(o.agence.partenaires)
  if (!metaPret() || !bm) return rien
  const jeton = await jetonMeta(o.client.user_id).catch(() => null)
  if (!jeton) return rien
  const attend = (n: string) => o.elements.some((e) => e.plateforme === 'Meta' && e.element === n && !fini(e))
  const lue = lirePage(saisie.page)
  let page: Envoi['page'] = null
  if (lue) {
    const p = await appelerMeta<{ id?: string; name?: string }>(lue.id ?? (lue.nom as string), { fields: 'id,name' }, { jeton, attente: 12000 }).catch(() => null)
    if (p?.id && /^\d+$/.test(p.id)) page = { id: p.id, nom: String(p.name ?? '') }
  }
  const mien = await appelerMeta<{ name?: string }>(bm, { fields: 'name' }, { jeton, attente: 12000 }).catch(() => null)
  const envoyees: string[] = []
  const demander = async (quoi: string, arete: string, params: Record<string, string>) => {
    const parti = await appelerMeta(`${bm}/${arete}`, params, { jeton, methode: 'POST', corps: true, attente: 15000 }).then(
      () => true,
      async (e) => {
        // La raison de Meta se garde dans le journal des lectures : le client, lui, passe au partage manuel.
        await noterEchecMeta(o.client.user_id, `demande_${quoi}`, e)
        return false
      },
    )
    if (parti) envoyees.push(quoi)
  }
  const idPage = page?.id ?? lue?.id
  if (idPage && (attend('page') || attend('instagram'))) await demander('page', 'client_pages', { page_id: idPage, permitted_tasks: JSON.stringify(['CREATE_CONTENT', 'ADVERTISE', 'ANALYZE']) })
  if (saisie.compte && attend('compte')) await demander('compte', 'client_ad_accounts', { adaccount_id: `act_${saisie.compte}`, permitted_tasks: JSON.stringify(['ADVERTISE', 'ANALYZE']) })
  return { page, envoyees, bm_nom: String(mien?.name ?? '').slice(0, 120) }
}

export const creneauxDuMoment = () => creneaux(Date.now())
