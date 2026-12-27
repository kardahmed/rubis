import { jetonTiktok, noterTiktok, rangerListeTiktok } from './donnees-tiktok'
import { DECOUPES_TIKTOK, ErreurTiktok, lireComptesTiktok, lireJoursTiktok, lireObjetsTiktok, lireRepartitionsTiktok, lireTotauxTiktok, type ObjetTiktok } from './tiktok-api'
import { adminClient } from './supabase/admin'
import { synchroniserCampagnesTiktok } from './tiktok-liaison'

// Ce que Rubis lit chez TikTok, et dans quel ordre (étape 1 validée le 21/12/2026). Une lecture avance par étapes courtes,
// chacune notée dans le journal des lectures. Elle s'arrête d'elle-même quand son temps est écoulé ou quand TikTok demande de
// ralentir, et la suivante reprend là où celle-ci s'est arrêtée.

const MINUTE = 60_000
const HEURE = 60 * MINUTE
// À quel âge chaque chose se relit.
const AGE = { liste: 24 * HEURE, structure: 55 * MINUTE, recent: 55 * MINUTE, totaux: 55 * MINUTE, repartitions: 20 * HEURE }
// Un compte qui diffuse (maquette validée par Ahmad le 27/12/2026) : ses campagnes, ses chiffres du jour et ses totaux se relisent
// toutes les quinze minutes, comme chez Meta.
const VIF = 14 * MINUTE
// Le passé se lit par morceaux de 30 jours (la limite de TikTok avec le jour en découpe), du plus récent au plus ancien,
// jusqu'à la création du compte, sans remonter plus de trois ans.
const MORCEAU = 30
const PASSE_MAX = 3 * 365

const PAQUET = 500
const jour = (d = new Date()) => d.toISOString().slice(0, 10)
const decaler = (j: string, n: number) => {
  const d = new Date(`${j}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return jour(d)
}
const vieux = (quand: string | null | undefined, age: number) => !quand || Date.now() - new Date(quand).getTime() >= age

async function ecrire(table: string, lignes: Record<string, unknown>[], conflit: string) {
  const admin = adminClient()
  for (let i = 0; i < lignes.length; i += PAQUET) {
    const { error } = await admin.from(table).upsert(lignes.slice(i, i + PAQUET), { onConflict: conflit })
    if (error) throw new Error(`Enregistrement dans ${table} : ${error.message}`)
  }
}

// Une date de lecture écrite sur le compte : si elle ne s'écrit pas, l'étape échoue et se voit dans le journal.
async function marquer(moi: string, compte: string, champs: Record<string, unknown>) {
  const { error } = await adminClient().from('tiktok_comptes').update(champs).eq('user_id', moi).eq('id', compte)
  if (error) throw new Error(`Compte pub de TikTok : ${error.message}`)
}

// La liste des comptes pub donnés à Rubis : relue chaque jour, ou tout de suite après la connexion et « Lire maintenant ».
export async function lireListeTiktok(moi: string, jeton: string) {
  const comptes = await lireComptesTiktok(jeton)
  await rangerListeTiktok(moi, comptes)
  return comptes.length
}

type CompteALire = { id: string; cree_le: string | null; lu_le: string | null; structure_le: string | null; totaux_le: string | null; repartitions_le: string | null; historique_jusqua: string | null; historique_fini: boolean }

// Une étape : elle s'exécute, se note dans le journal, et dit si la lecture peut continuer (pas quand TikTok demande d'attendre
// ou quand la connexion n'est plus valable).
async function etape(moi: string, quoi: string, compte: string, faire: () => Promise<number>): Promise<'ok' | 'stop' | 'echec'> {
  const debut = new Date().toISOString()
  try {
    const lignes = await faire()
    await noterTiktok(moi, quoi, compte, debut, null, lignes)
    return 'ok'
  } catch (e) {
    await noterTiktok(moi, quoi, compte, debut, e)
    return e instanceof ErreurTiktok && (e.genre === 'limite' || e.genre === 'jeton') ? 'stop' : 'echec'
  }
}

// Les campagnes, ad groups et pubs d'un compte : ce qu'il y a, et ce qui a disparu reste en place avec ses chiffres.
async function lireStructure(moi: string, jeton: string, compte: string) {
  const maintenant = new Date().toISOString()
  const [campagnes, adgroups, ads] = [await lireObjetsTiktok(jeton, compte, 'campagne'), await lireObjetsTiktok(jeton, compte, 'adgroup'), await lireObjetsTiktok(jeton, compte, 'ad')]
  const base = (o: ObjetTiktok) => ({ user_id: moi, id: o.id, compte_id: compte, nom: o.nom, etat: o.etat, statut: o.statut, vu_le: maintenant })
  await ecrire('tiktok_campagnes', campagnes.map((o) => ({ ...base(o), objectif: o.objectif, budget: o.budget, mode_budget: o.mode_budget, cree_le: o.cree_le, modifie_le: o.modifie_le })), 'user_id,id')
  await ecrire('tiktok_adgroups', adgroups.map((o) => ({ ...base(o), campagne_id: o.campagne_id, debut: o.debut, fin: o.fin })), 'user_id,id')
  await ecrire('tiktok_ads', ads.map((o) => ({ ...base(o), campagne_id: o.campagne_id, adgroup_id: o.adgroup_id, video_id: o.video_id, texte: o.texte })), 'user_id,id')
  await marquer(moi, compte, { structure_le: maintenant })
  return campagnes.length + adgroups.length + ads.length
}

// Les chiffres de chaque pub, jour par jour, sur une période d'au plus 30 jours. La campagne et l'ad group de chaque pub
// viennent de la structure déjà lue.
async function lireJours(moi: string, jeton: string, compte: string, debut: string, fin: string) {
  const lignes = await lireJoursTiktok(jeton, compte, debut, fin)
  if (!lignes.length) return 0
  const admin = adminClient()
  const ids = [...new Set(lignes.map((l) => l.ad_id))]
  const parents = new Map<string, { campagne_id: string; adgroup_id: string }>()
  for (let i = 0; i < ids.length; i += PAQUET) {
    const { data } = await admin.from('tiktok_ads').select('id,campagne_id,adgroup_id').eq('user_id', moi).in('id', ids.slice(i, i + PAQUET))
    for (const a of (data ?? []) as { id: string; campagne_id: string; adgroup_id: string }[]) parents.set(a.id, a)
  }
  const maintenant = new Date().toISOString()
  await ecrire(
    'tiktok_jours',
    lignes.map((l) => ({ user_id: moi, compte_id: compte, ...l, campagne_id: parents.get(l.ad_id)?.campagne_id ?? '', adgroup_id: parents.get(l.ad_id)?.adgroup_id ?? '', lu_le: maintenant })),
    'user_id,ad_id,jour',
  )
  return lignes.length
}

// Les totaux depuis le début, à chaque niveau : la couverture et la répétition comme TikTok les compte, sans doublon.
async function lireTotaux(moi: string, jeton: string, compte: string) {
  const maintenant = new Date().toISOString()
  let n = 0
  for (const [niveau, nom] of [
    ['AUCTION_CAMPAIGN', 'campagne'],
    ['AUCTION_ADGROUP', 'adgroup'],
    ['AUCTION_AD', 'ad'],
  ] as const) {
    const lignes = await lireTotauxTiktok(jeton, compte, niveau)
    await ecrire('tiktok_totaux', lignes.map((l) => ({ user_id: moi, niveau: nom, compte_id: compte, ...l, lu_le: maintenant })), 'user_id,niveau,id')
    n += lignes.length
  }
  await marquer(moi, compte, { totaux_le: maintenant })
  // Les campagnes de Rubis reliées à TikTok (étape 2) prennent ces nouveaux chiffres.
  await synchroniserCampagnesTiktok(moi)
  return n
}

// L'âge et le genre, la région et l'emplacement de chaque campagne, sur la dernière année.
async function lireRepartitions(moi: string, jeton: string, compte: string, debutCompte: string | null) {
  const fin = jour()
  const debut = [decaler(fin, -364), debutCompte ? debutCompte.slice(0, 10) : ''].sort().at(-1) as string
  const maintenant = new Date().toISOString()
  let n = 0
  for (const decoupe of DECOUPES_TIKTOK) {
    const lignes = await lireRepartitionsTiktok(jeton, compte, decoupe, debut, fin)
    await ecrire('tiktok_repartitions', lignes.map((l) => ({ user_id: moi, compte_id: compte, genre: decoupe.genre, ...l, lu_le: maintenant })), 'user_id,campagne_id,genre,cle')
    n += lignes.length
  }
  await marquer(moi, compte, { repartitions_le: maintenant })
  return n
}

// Toute la lecture d'une personne : la liste si elle a vieilli, puis, compte coché par compte coché, ce qui a l'âge d'être relu,
// puis le passé, morceau par morceau, tant qu'il reste du temps. « forcer » (« Actualiser » sur Media buying) : ces comptes-là
// seulement, et tout de suite leurs campagnes, leurs chiffres du jour et leurs totaux ; ni la liste, ni le reste, ni le passé.
export async function lireToutTiktok(moi: string, duree: number, o: { forcer?: string[] } = {}) {
  const finLecture = Date.now() + duree
  const jeton = await jetonTiktok(moi)
  if (!jeton) return
  const admin = adminClient()
  const { data: connexion } = await admin.from('tiktok_connexions').select('liste_lue_le').eq('user_id', moi).maybeSingle()
  if (!connexion) return
  if (!o.forcer && vieux((connexion as { liste_lue_le: string | null }).liste_lue_le, AGE.liste)) {
    const issue = await etape(moi, 'liste', '', () => lireListeTiktok(moi, jeton))
    if (issue === 'stop') return
  }
  const { data } = await admin.from('tiktok_comptes').select('id,cree_le,lu_le,structure_le,totaux_le,repartitions_le,historique_jusqua,historique_fini').eq('user_id', moi).eq('lu', true).eq('donne', true)
  const comptes = ((data ?? []) as CompteALire[]).filter((c) => !o.forcer || o.forcer.includes(c.id))
  const reste = () => Date.now() < finLecture
  // Les comptes qui ont une campagne allumée.
  const { data: allumees } = await admin.from('tiktok_campagnes').select('compte_id').eq('user_id', moi).eq('etat', 'ENABLE').limit(2000)
  const vifs = new Set(((allumees ?? []) as { compte_id: string }[]).map((x) => x.compte_id))
  const du = (quand: string | null, age: number, compte: string) => Boolean(o.forcer) || vieux(quand, vifs.has(compte) ? VIF : age)

  for (const c of comptes) {
    if (!reste()) return
    if (du(c.structure_le, AGE.structure, c.id) && (await etape(moi, 'structure', c.id, () => lireStructure(moi, jeton, c.id))) === 'stop') return
    if (!reste()) return
    if (du(c.lu_le, AGE.recent, c.id)) {
      const issue = await etape(moi, 'recent', c.id, async () => {
        const n = await lireJours(moi, jeton, c.id, decaler(jour(), -2), jour())
        await marquer(moi, c.id, { lu_le: new Date().toISOString() })
        return n
      })
      if (issue === 'stop') return
    }
    if (!reste()) return
    if (du(c.totaux_le, AGE.totaux, c.id) && (await etape(moi, 'totaux', c.id, () => lireTotaux(moi, jeton, c.id))) === 'stop') return
    if (!reste() || o.forcer) continue
    if (vieux(c.repartitions_le, AGE.repartitions) && (await etape(moi, 'repartitions', c.id, () => lireRepartitions(moi, jeton, c.id, c.cree_le))) === 'stop') return
  }
  if (o.forcer) return

  // Le passé, du plus récent au plus ancien : chaque compte avance d'un morceau à la fois, tant qu'il reste du temps.
  for (const c of comptes) {
    if (c.historique_fini) continue
    const plancher = [decaler(jour(), -PASSE_MAX), c.cree_le ? c.cree_le.slice(0, 10) : ''].sort().at(-1) as string
    let jusqua = c.historique_jusqua ?? decaler(jour(), -2)
    while (reste()) {
      const fin = decaler(jusqua, -1)
      if (fin < plancher) {
        await marquer(moi, c.id, { historique_fini: true }).catch(() => null)
        break
      }
      const debut = [decaler(fin, -(MORCEAU - 1)), plancher].sort().at(-1) as string
      const issue = await etape(moi, `historique ${debut} → ${fin}`, c.id, async () => {
        const n = await lireJours(moi, jeton, c.id, debut, fin)
        await marquer(moi, c.id, { historique_jusqua: debut, ...(debut <= plancher ? { historique_fini: true } : {}) })
        return n
      })
      if (issue !== 'ok') return
      jusqua = debut
      if (debut <= plancher) break
    }
  }
}
