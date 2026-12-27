import { jetonMeta, rangerListeMeta } from './donnees-meta'
import { ErreurMeta, lireAdSetsMeta, lireAdsMeta, lireCampagnesMeta, lireChiffresMeta, lireComptesMeta, lireCreatifsAdsMeta, lireEtiquettesCampagnesMeta, lireFormatsImagesMeta, lireFormatsVideosMeta, lireJournalMeta, lireNomsPagesMeta, lirePagesAdsMeta, lirePagesDuBmMeta, lirePagesMeta, lirePagesPromuesMeta, attenteMeta, usageMeta, type Chiffres, type Decoupe, type FormatMedia, type LigneBase } from './meta-api'
import { lireAudiencesMeta, lireEnregistreesMeta } from './meta-audiences'
import { remplirTaux } from './meta-taux'
import { adminClient } from './supabase/admin'

// Ce que Rubis lit chez Meta, et dans quel ordre. Une lecture avance par étapes courtes, chacune notée dans le journal
// des lectures. Elle s'arrête d'elle-même quand son temps est écoulé ou quand Meta demande de ralentir, et la suivante
// reprend là où celle-ci s'est arrêtée : rien n'est lu deux fois pour rien, rien n'est sauté.

const MINUTE = 60_000
const HEURE = 60 * MINUTE
// À quel âge chaque chose se relit.
const AGE = { liste: 24 * HEURE, structure: 55 * MINUTE, recent: 55 * MINUTE, heures: 55 * MINUTE, journal: 55 * MINUTE, creatifs: 55 * MINUTE, semaine: 20 * HEURE, repartitions: 20 * HEURE, totaux: 20 * HEURE, audiences: 5 * HEURE }
// Un compte qui diffuse (maquette validée par Ahmad le 27/12/2026) : ses campagnes, ses chiffres du jour et ses totaux se relisent
// toutes les quinze minutes. La tâche planifiée passe toutes les cinq minutes : quatorze minutes tombent au quart d'heure.
const VIF = 14 * MINUTE
// Au-delà de cette part du plafond de Meta, la lecture s'arrête et reprend plus tard.
const PLAFOND = 80

// Le passé se lit par morceaux, du plus récent au plus ancien. « mois » : jusqu'où Meta garde (37 mois jour par jour,
// 13 mois heure par heure). « depart » : le jour le plus ancien que la lecture de tous les jours couvre déjà.
// « morceaux » : les tailles essayées, en jours ; si Meta trouve un morceau trop gros, Rubis le recoupe.
type Passe = 'historique' | 'heures' | 'repartitions' | 'journal' | 'repartitions_ads'
const PASSES: { nom: Passe; mois: number; depart: number; morceaux: number[] }[] = [
  { nom: 'historique', mois: 37, depart: -9, morceaux: [31, 7, 1] },
  { nom: 'heures', mois: 13, depart: -1, morceaux: [7, 1] },
  { nom: 'repartitions', mois: 13, depart: -9, morceaux: [31, 7, 1] },
  { nom: 'journal', mois: 13, depart: -3, morceaux: [31, 7] },
  // Après les autres : le même passé, pub par pub, avec le pays et l'appareil en plus. Pub par pub, une semaine est déjà
  // un gros morceau (les régions surtout) : pas de morceau d'un mois. Il part du jour où s'arrête la lecture de tous les jours des régions.
  { nom: 'repartitions_ads', mois: 13, depart: -2, morceaux: [7, 1] },
]
// Les trois répartitions d'un ad set : ce que Meta découpe, et le nom gardé dans Rubis.
const REPARTITIONS: { genre: string; decoupe: Decoupe[] }[] = [
  { genre: 'age_genre', decoupe: ['age', 'gender'] },
  { genre: 'emplacement', decoupe: ['publisher_platform', 'platform_position'] },
  { genre: 'region', decoupe: ['region'] },
]
// Pub par pub (15/12/2026) : les mêmes, plus le pays et l'appareil.
const REPARTITIONS_ADS: { genre: string; decoupe: Decoupe[] }[] = [...REPARTITIONS, { genre: 'pays', decoupe: ['country'] }, { genre: 'appareil', decoupe: ['impression_device'] }]

export async function lireListeMeta(moi: string, jeton: string) {
  const comptes = await lireComptesMeta(jeton)
  // La liste des pages demande sa propre permission : si elle a été refusée, les comptes pub se lisent quand même.
  const pages = await lirePagesMeta(jeton).catch((e) => {
    if (e instanceof ErreurMeta && (e.genre === 'jeton' || e.genre === 'limite')) throw e
    return null
  })
  await rangerListeMeta(moi, comptes, pages)
  return { comptes: comptes.length, pages: pages ? pages.length : null }
}

// Le jour qu'il est dans le fuseau d'un compte : les chiffres de Meta sont rangés par jour du compte.
function jourDans(fuseau: string, quand = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: fuseau || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(quand)
  } catch {
    return quand.toISOString().slice(0, 10)
  }
}
const decaler = (jour: string, n: number) => {
  const d = new Date(`${jour}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const moisAvant = (jour: string, n: number) => {
  const d = new Date(`${jour}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() - n)
  return d.toISOString().slice(0, 10)
}
const vieux = (instant: string | null, age: number) => !instant || Date.now() - new Date(instant).getTime() > age
// Rien qui ressemble à une clé ne s'écrit dans le journal.
const propre = (message: string) => message.replace(/[A-Za-z0-9_|-]{24,}/g, '…').slice(0, 400)

type Avancement = Record<`${Passe}_jusqua`, string | null> & Record<`${Passe}_fini`, boolean>
type Compte = Avancement & {
  id: string
  fuseau: string
  cree_le: string | null
  structure_lue_le: string | null
  recent_lu_le: string | null
  heures_lues_le: string | null
  journal_lu_le: string | null
  semaine_lue_le: string | null
  repartitions_lues_le: string | null
  repartitions_ads_lues_le: string | null
  creatifs_lus_le: string | null
  totaux_lus_le: string | null
  audiences_lues_le: string | null
}
const COLONNES =
  'id,fuseau,cree_le,structure_lue_le,recent_lu_le,heures_lues_le,journal_lu_le,semaine_lue_le,repartitions_lues_le,totaux_lus_le,audiences_lues_le,historique_jusqua,historique_fini,heures_jusqua,heures_fini,repartitions_jusqua,repartitions_fini,journal_jusqua,journal_fini,repartitions_ads_lues_le,repartitions_ads_jusqua,repartitions_ads_fini,creatifs_lus_le'
type Issue = 'ok' | 'erreur' | 'limite' | 'jeton'
export type Bilan = { etat: 'ok' | 'reconnecter' | 'limite' | 'occupe'; etapes: number; erreurs: number }

// « forcer » (« Actualiser » sur Media buying) : ces comptes-là seulement, et tout de suite leurs campagnes, leurs chiffres du jour
// et leurs totaux, quel que soit leur âge ; ni la liste, ni le reste, ni le passé.
export async function lireToutMeta(moi: string, budgetMs = 30_000, o: { forcer?: string[] } = {}): Promise<Bilan> {
  const admin = adminClient()
  const fin = Date.now() + budgetMs
  const jeton = await jetonMeta(moi)
  if (!jeton) return { etat: 'reconnecter', etapes: 0, erreurs: 0 }

  // Une seule lecture à la fois. Un verrou laissé par une lecture interrompue saute au bout de six minutes. « Actualiser » ne
  // prend pas le verrou : il ne relit que les campagnes, les chiffres du jour et les totaux, et n'attend pas la fin d'une longue
  // lecture du passé.
  let listeLue: string | null = null
  if (!o.forcer) {
    const depart = new Date()
    const perime = new Date(depart.getTime() - 6 * MINUTE).toISOString()
    const { data: pris } = await admin.from('meta_connexions').update({ lecture_debut: depart.toISOString() }).eq('user_id', moi).or(`lecture_debut.is.null,lecture_debut.lt."${perime}"`).select('liste_lue_le')
    if (!pris?.length) return { etat: 'occupe', etapes: 0, erreurs: 0 }
    listeLue = (pris[0] as { liste_lue_le: string | null }).liste_lue_le
  }

  const bilan: Bilan = { etat: 'ok', etapes: 0, erreurs: 0 }

  // Les taux du marché des devises des comptes lus : les jours qui manquent, au plus vingt secondes.
  try {
    const debutTaux = Date.now()
    const ajoutes = await remplirTaux(Math.min(o.forcer ? 5_000 : 20_000, Math.max(0, fin - Date.now() - 5_000)))
    if (ajoutes) await admin.from('meta_lectures').insert({ user_id: moi, quoi: 'taux', compte_id: '', etat: 'ok', lignes: ajoutes, duree_ms: Date.now() - debutTaux, message: '' })
  } catch {
    // Les taux se reprendront à la lecture suivante.
  }
  const assez = () => Date.now() >= fin || usageMeta() >= PLAFOND

  // Une étape : elle se fait, puis s'écrit dans le journal avec sa durée, son nombre de lignes, et l'erreur de Meta s'il y en a une.
  const etape = async (quoi: string, compte: string, faire: () => Promise<number>): Promise<Issue> => {
    const debut = Date.now()
    let issue: Issue = 'ok'
    let lignes = 0
    let message = ''
    // Le verrou est daté du début de l'étape en cours : une longue lecture, faite d'étapes de quelques minutes, ne passe pas pour interrompue.
    if (!o.forcer) await admin.from('meta_connexions').update({ lecture_debut: new Date(debut).toISOString() }).eq('user_id', moi)
    try {
      lignes = await faire()
    } catch (e) {
      if (e instanceof ErreurMeta) {
        issue = e.genre === 'limite' ? 'limite' : e.genre === 'jeton' ? 'jeton' : 'erreur'
        // Media buying lit « reprise dans N min » pour dire à quelle heure « Actualiser » pourra réessayer.
        message = `${e.code}${e.sous ? `/${e.sous}` : ''} ${e.message}${issue === 'limite' && attenteMeta() > 0 ? ` (reprise dans ${attenteMeta()} min)` : ''}`
      } else {
        issue = 'erreur'
        message = e instanceof Error ? e.message : 'erreur'
      }
    }
    bilan.etapes += 1
    if (issue !== 'ok') bilan.erreurs += 1
    await admin.from('meta_lectures').insert({ user_id: moi, compte_id: compte, quoi, debut: new Date(debut).toISOString(), duree_ms: Date.now() - debut, lignes, etat: issue === 'ok' ? 'ok' : issue === 'limite' ? 'limite' : 'erreur', message: propre(message) })
    return issue
  }
  // Meta demande de ralentir, ou a fermé la connexion : toute la lecture s'arrête là.
  const stop = (issue: Issue) => {
    if (issue === 'limite') bilan.etat = 'limite'
    if (issue === 'jeton') bilan.etat = 'reconnecter'
    return issue === 'limite' || issue === 'jeton'
  }

  // Range des lignes par paquets. Deux lignes de même clé dans un paquet feraient échouer l'écriture : la dernière gagne.
  const ranger = async (table: string, lignes: LigneBase[], conflit: string, garder = false) => {
    const cles = conflit.split(',')
    const uniques = [...new Map(lignes.map((l) => [cles.map((c) => String(l[c])).join('\u0001'), l])).values()]
    for (let i = 0; i < uniques.length; i += 500) {
      const { error } = await admin.from(table).upsert(uniques.slice(i, i + 500), { onConflict: conflit, ignoreDuplicates: garder })
      if (error) throw new Error(`${table} : ${error.message}`)
    }
  }
  const noter = async (compte: string, champs: Record<string, string | boolean | null>) => {
    const { error } = await admin.from('meta_comptes').update(champs).eq('user_id', moi).eq('id', compte)
    if (error) throw new Error(`meta_comptes : ${error.message}`)
  }
  const maintenant = () => new Date().toISOString()

  // Campagnes, ad sets et pubs d'un compte, tels qu'ils sont maintenant.
  const lireStructure = async (compte: string) => {
    const vu_le = maintenant()
    const avec = (lignes: LigneBase[]) => lignes.map((l) => ({ user_id: moi, ...l, vu_le }))
    const campagnes = await lireCampagnesMeta(jeton, compte)
    await ranger('meta_campagnes', avec(campagnes), 'user_id,id')
    const adsets = await lireAdSetsMeta(jeton, compte)
    await ranger('meta_adsets', avec(adsets), 'user_id,id')
    const ads = await lireAdsMeta(jeton, compte)
    await ranger('meta_ads', avec(ads), 'user_id,id')
    return campagnes.length + adsets.length + ads.length
  }

  // L'apparence de chaque pub (vidéo ou image, vignette, texte) : les adresses des vignettes de Meta ne durent que quelques jours,
  // elles sont donc relues à chaque fois. Puis la taille des vidéos et des images pas encore connues, lue une seule fois.
  const lireCreatifs = async (compte: string) => {
    const creatifs = await lireCreatifsAdsMeta(jeton, compte)
    const { data: connus, error } = await admin.from('meta_ads').select('id,video_id,image_hash').eq('user_id', moi).eq('compte_id', compte).limit(20000)
    if (error) throw new Error(`meta_ads : ${error.message}`)
    const avant = new Map(((connus ?? []) as { id: string; video_id: string; image_hash: string }[]).map((a) => [a.id, a]))
    const creatif_lu_le = maintenant()
    const lignes = creatifs.map((c) => ({ user_id: moi, compte_id: compte, ...c, creatif_lu_le }))
    // Le visuel d'une pub a changé : sa taille est à relire.
    const change = (c: { id: string; video_id: string; image_hash: string }) => {
      const a = avant.get(c.id)
      return !!a && (a.video_id || a.image_hash) !== '' && (a.video_id !== c.video_id || a.image_hash !== c.image_hash)
    }
    await ranger('meta_ads', lignes.filter((l) => !change(l)), 'user_id,id')
    await ranger('meta_ads', lignes.filter(change).map((l) => ({ ...l, largeur: null, hauteur: null, duree: null })), 'user_id,id')

    // Les tailles : au plus 50 vidéos et 100 images par lecture, le reste à la suivante.
    const { data: sans, error: e2 } = await admin.from('meta_ads').select('video_id,image_hash').eq('user_id', moi).eq('compte_id', compte).is('largeur', null).not('creatif_lu_le', 'is', null).limit(2000)
    if (e2) throw new Error(`meta_ads : ${e2.message}`)
    const aLire = (sans ?? []) as { video_id: string; image_hash: string }[]
    const noterTailles = async (colonne: 'video_id' | 'image_hash', tailles: Map<string, FormatMedia>) => {
      for (const [cle, f] of tailles) {
        const { error: e3 } = await admin.from('meta_ads').update({ largeur: f.largeur, hauteur: f.hauteur, duree: f.duree }).eq('user_id', moi).eq('compte_id', compte).eq(colonne, cle)
        if (e3) throw new Error(`meta_ads : ${e3.message}`)
      }
    }
    const videos = [...new Set(aLire.map((a) => a.video_id).filter(Boolean))].slice(0, 50)
    if (videos.length) await noterTailles('video_id', await lireFormatsVideosMeta(jeton, videos))
    const images = [...new Set(aLire.filter((a) => !a.video_id && a.image_hash).map((a) => a.image_hash))].slice(0, 100)
    if (images.length) await noterTailles('image_hash', await lireFormatsImagesMeta(jeton, compte, images))
    // Ni vidéo ni image du compte (une publication de la page, par exemple) : pas de taille à chercher.
    const { error: e4 } = await admin.from('meta_ads').update({ largeur: 0, hauteur: 0 }).eq('user_id', moi).eq('compte_id', compte).is('largeur', null).not('creatif_lu_le', 'is', null).eq('video_id', '').eq('image_hash', '')
    if (e4) throw new Error(`meta_ads : ${e4.message}`)
    // Les tags des campagnes, lus à part de la structure : s'ils échouent, rien d'autre ne casse.
    await lireEtiquettes(compte).catch((e) => {
      if (e instanceof ErreurMeta && (e.genre === 'jeton' || e.genre === 'limite')) throw e
    })
    // La page de chaque pub (filtre des Créatifs), lue à part elle aussi.
    await lirePages(compte).catch((e) => {
      if (e instanceof ErreurMeta && (e.genre === 'jeton' || e.genre === 'limite')) throw e
    })
    return creatifs.length
  }

  // Les tags de chaque campagne (ses « étiquettes » chez Meta) : l'attribution en lot y lit le client quand le nom ne le dit pas.
  // Seules les campagnes déjà lues, et dont les tags ont changé, sont réécrites.
  // La page de chaque pub : seules les pubs dont la page a changé sont réécrites. Puis le nom des pages que mes comptes ne
  // listent pas, demandé une seule fois par page.
  const lirePages = async (compte: string) => {
    const lues = await lirePagesAdsMeta(jeton, compte)
    if (lues.length === 0) return
    const avant = new Map<string, { page_id: string; page_nom: string }>()
    for (let de = 0; ; de += 1000) {
      const { data, error } = await admin.from('meta_ads').select('id,page_id,page_nom').eq('user_id', moi).eq('compte_id', compte).order('id').range(de, de + 999)
      if (error) throw new Error(`meta_ads : ${error.message}`)
      for (const a of (data ?? []) as { id: string; page_id: string; page_nom: string }[]) avant.set(a.id, a)
      if ((data ?? []).length < 1000) break
    }
    const parPage = new Map<string, string[]>()
    for (const a of lues) {
      const connu = avant.get(a.id)
      if (!connu || connu.page_id === a.page_id) continue
      parPage.set(a.page_id, [...(parPage.get(a.page_id) ?? []), a.id])
    }
    for (const [page_id, ids] of parPage)
      for (let i = 0; i < ids.length; i += 200) {
        const { error } = await admin.from('meta_ads').update({ page_id, page_nom: '' }).eq('user_id', moi).in('id', ids.slice(i, i + 200))
        if (error) throw new Error(`meta_ads : ${error.message}`)
      }
    // Les pages sans nom : ni dans mes pages, ni déjà nommées sur une de leurs pubs.
    const pages = [...new Set(lues.map((a) => a.page_id))]
    const { data: miennes, error: e2 } = await admin.from('meta_pages').select('id').eq('user_id', moi).in('id', pages)
    if (e2) throw new Error(`meta_pages : ${e2.message}`)
    const { data: nommees, error: e3 } = await admin.from('meta_ads').select('page_id').eq('user_id', moi).in('page_id', pages).neq('page_nom', '').limit(5000)
    if (e3) throw new Error(`meta_ads : ${e3.message}`)
    const connues = new Set([...((miennes ?? []) as { id: string }[]).map((p) => p.id), ...((nommees ?? []) as { page_id: string }[]).map((a) => a.page_id)])
    const sansNom = pages.filter((p) => !connues.has(p)).slice(0, 80)
    if (sansNom.length === 0) return
    // D'abord les pages au nom desquelles ce compte a diffusé (celles d'un client y sont) ; le reste, page par page.
    // Le refus de Meta se garde dans le journal des lectures : c'est là qu'on voit pourquoi un nom manque.
    const refus = (quoi: string, e: unknown) =>
      admin.from('meta_lectures').insert({ user_id: moi, compte_id: compte, quoi: `noms des pages, ${quoi}`, etat: 'erreur', message: propre(e instanceof ErreurMeta ? `${e.code}${e.sous ? `/${e.sous}` : ''} ${e.message}` : e instanceof Error ? e.message : 'erreur') })
    const noms = await lirePagesPromuesMeta(jeton, compte).catch(async (e) => {
      if (e instanceof ErreurMeta && (e.genre === 'jeton' || e.genre === 'limite')) throw e
      await refus('promote_pages', e)
      return new Map<string, string>()
    })
    // Puis les pages du Business Manager du compte : celles qu'un client lui a partagées y sont.
    if (sansNom.some((p) => !noms.has(p))) {
      const { data: bm } = await admin.from('meta_comptes').select('bm_id').eq('user_id', moi).eq('id', compte).maybeSingle()
      const bmId = (bm as { bm_id: string } | null)?.bm_id
      if (bmId) for (const [id, nom] of await lirePagesDuBmMeta(jeton, bmId, refus)) if (!noms.has(id)) noms.set(id, nom)
    }
    const parLesListes = noms.size
    const restantes = sansNom.filter((p) => !noms.has(p))
    if (restantes.length) for (const [id, nom] of await lireNomsPagesMeta(jeton, restantes)) noms.set(id, nom)
    let trouvees = 0
    for (const page_id of sansNom) {
      const page_nom = noms.get(page_id)
      if (!page_nom) continue
      trouvees += 1
      const { error } = await admin.from('meta_ads').update({ page_nom }).eq('user_id', moi).eq('page_id', page_id)
      if (error) throw new Error(`meta_ads : ${error.message}`)
    }
    // Ce que Meta a bien voulu donner, dans le journal : quand un nom manque, on y lit pourquoi.
    await admin.from('meta_lectures').insert({ user_id: moi, compte_id: compte, quoi: 'noms des pages', lignes: trouvees, etat: 'ok', message: `${sansNom.length} sans nom, ${parLesListes} pages dans les listes de Meta, ${trouvees} trouvées` })
  }

  const lireEtiquettes = async (compte: string) => {
    const lues = await lireEtiquettesCampagnesMeta(jeton, compte)
    const avant = new Map<string, string>()
    for (let de = 0; ; de += 1000) {
      const { data, error } = await admin.from('meta_campagnes').select('id,etiquettes').eq('user_id', moi).eq('compte_id', compte).order('id').range(de, de + 999)
      if (error) throw new Error(`meta_campagnes : ${error.message}`)
      for (const c of (data ?? []) as { id: string; etiquettes: unknown }[]) avant.set(c.id, JSON.stringify(c.etiquettes ?? []))
      if ((data ?? []).length < 1000) break
    }
    for (const c of lues) {
      if (!avant.has(c.id) || avant.get(c.id) === JSON.stringify(c.etiquettes)) continue
      const { error } = await admin.from('meta_campagnes').update({ etiquettes: c.etiquettes }).eq('user_id', moi).eq('id', c.id)
      if (error) throw new Error(`meta_campagnes : ${error.message}`)
    }
  }

  // Les chiffres jour par jour, pub par pub, entre deux jours (compris).
  const lireJours = async (compte: string, depuis: string, jusqua: string) => {
    const chiffres = (await lireChiffresMeta(jeton, compte, { niveau: 'ad', depuis, jusqua, parJour: true })).filter((c) => c.ad_id && /^\d{4}-\d{2}-\d{2}$/.test(c.debut))
    const lu_le = maintenant()
    await ranger(
      'meta_jours',
      chiffres.map((c) => ({ user_id: moi, ad_id: c.ad_id, jour: c.debut, compte_id: compte, campagne_id: c.campagne_id, adset_id: c.adset_id, ...mesures(c), ...video(c), lu_le })),
      'user_id,ad_id,jour',
    )
    // Une pub supprimée chez Meta a encore des chiffres : elle garde au moins son nom, sans écraser ce qui est déjà connu.
    const unique = (cle: (c: Chiffres) => string, ligne: (c: Chiffres) => LigneBase) => chiffres.filter((c) => cle(c)).map((c) => ({ user_id: moi, compte_id: compte, ...ligne(c) }))
    await ranger('meta_campagnes', unique((c) => c.campagne_id, (c) => ({ id: c.campagne_id, nom: c.campagne_nom })), 'user_id,id', true)
    await ranger('meta_adsets', unique((c) => c.adset_id, (c) => ({ id: c.adset_id, campagne_id: c.campagne_id, nom: c.adset_nom })), 'user_id,id', true)
    await ranger('meta_ads', unique((c) => c.ad_id, (c) => ({ id: c.ad_id, campagne_id: c.campagne_id, adset_id: c.adset_id, nom: c.ad_nom })), 'user_id,id', true)
    return chiffres.length
  }

  // Les chiffres heure par heure, campagne par campagne, à l'heure du compte. Meta écrit l'heure « 13:00:00 - 13:59:59 ».
  const lireHeures = async (compte: string, depuis: string, jusqua: string) => {
    const chiffres = await lireChiffresMeta(jeton, compte, { niveau: 'campaign', depuis, jusqua, parJour: true, decoupe: ['hourly_stats_aggregated_by_advertiser_time_zone'] })
    const lu_le = maintenant()
    const lignes = chiffres
      .map((c) => ({ c, heure: /^\d{2}:/.test(c.cles[0] ?? '') ? Number(c.cles[0].slice(0, 2)) : -1 }))
      .filter(({ c, heure }) => c.campagne_id && /^\d{4}-\d{2}-\d{2}$/.test(c.debut) && heure >= 0 && heure <= 23)
      .map(({ c, heure }) => ({ user_id: moi, campagne_id: c.campagne_id, jour: c.debut, heure, compte_id: compte, ...repartis(c), lu_le }))
    await ranger('meta_heures', lignes, 'user_id,campagne_id,jour,heure')
    return lignes.length
  }

  // Les chiffres de chaque ad set, jour par jour, répartis par âge et genre, par emplacement et par région.
  const lireRepartitions = async (compte: string, depuis: string, jusqua: string) => {
    let total = 0
    for (const { genre, decoupe } of REPARTITIONS) {
      const chiffres = await lireChiffresMeta(jeton, compte, { niveau: 'adset', depuis, jusqua, parJour: true, decoupe })
      const lu_le = maintenant()
      const lignes = chiffres
        .filter((c) => c.adset_id && /^\d{4}-\d{2}-\d{2}$/.test(c.debut))
        .map((c) => ({ user_id: moi, adset_id: c.adset_id, jour: c.debut, genre, cle: c.cles.join('|').slice(0, 240), compte_id: compte, campagne_id: c.campagne_id, ...repartis(c), lu_le }))
      await ranger('meta_repartitions', lignes, 'user_id,adset_id,jour,genre,cle')
      total += lignes.length
    }
    return total
  }

  // Les mêmes répartitions pub par pub, avec le pays et l'appareil : ce que l'onglet Ads de Media buying découpe.
  // « regionsDepuis » : les régions sont de loin les plus longues à lire (dix jours du plus gros compte : trois minutes et demie),
  // et Meta n'y compte que ce qui se fait chez lui, juste en deux jours : la lecture de tous les jours ne relit que leurs trois derniers jours.
  const lireRepartitionsAds = async (compte: string, depuis: string, jusqua: string, regionsDepuis?: string) => {
    let total = 0
    for (const { genre, decoupe } of REPARTITIONS_ADS) {
      const du = genre === 'region' && regionsDepuis && regionsDepuis > depuis ? regionsDepuis : depuis
      const chiffres = await lireChiffresMeta(jeton, compte, { niveau: 'ad', depuis: du, jusqua, parJour: true, decoupe })
      const lu_le = maintenant()
      const lignes = chiffres
        .filter((c) => c.ad_id && /^\d{4}-\d{2}-\d{2}$/.test(c.debut))
        .map((c) => ({ user_id: moi, ad_id: c.ad_id, jour: c.debut, genre, cle: c.cles.join('|').slice(0, 240), compte_id: compte, campagne_id: c.campagne_id, adset_id: c.adset_id, ...repartis(c), lu_le }))
      await ranger('meta_repartitions_ads', lignes, 'user_id,ad_id,jour,genre,cle')
      total += lignes.length
    }
    return total
  }

  // Ce qui a été modifié dans le compte : le journal de Meta.
  const lireJournal = async (compte: string, depuis: string, jusqua: string) => {
    const modifications = await lireJournalMeta(jeton, compte, depuis, jusqua)
    const lu_le = maintenant()
    await ranger('meta_journal', modifications.map((m) => ({ user_id: moi, compte_id: compte, ...m, lu_le })), 'user_id,compte_id,quand,type,objet_id')
    return modifications.length
  }

  // Les totaux depuis le début, aux trois niveaux : c'est là que se lit la couverture.
  const lireTotaux = async (compte: string) => {
    const lu_le = maintenant()
    let lignes = 0
    for (const [niveau, nom, cle] of [['campaign', 'campagne', 'campagne_id'], ['adset', 'adset', 'adset_id'], ['ad', 'ad', 'ad_id']] as const) {
      const chiffres = (await lireChiffresMeta(jeton, compte, { niveau })).filter((c) => c[cle])
      await ranger('meta_totaux', chiffres.map((c) => ({ user_id: moi, niveau: nom, id: c[cle], compte_id: compte, ...mesures(c), p25: c.p25, p50: c.p50, p75: c.p75, p95: c.p95, p100: c.p100, debut: c.debut || null, fin: c.fin || null, lu_le })), 'user_id,niveau,id')
      lignes += chiffres.length
    }
    return lignes
  }

  // Les audiences du compte et ses audiences enregistrées. Le rattachement à un client (fait par moi) n'est jamais écrasé ;
  // une audience supprimée chez Meta disparaît de Rubis.
  const lireAudiences = async (compte: string) => {
    const vu_le = maintenant()
    const audiences = await lireAudiencesMeta(jeton, compte)
    await ranger('meta_audiences', audiences.map((a) => ({ user_id: moi, ...a, vu_le })), 'user_id,id')
    const enregistrees = await lireEnregistreesMeta(jeton, compte)
    await ranger('meta_audiences_enregistrees', enregistrees.map((a) => ({ user_id: moi, ...a, vu_le })), 'user_id,id')
    for (const table of ['meta_audiences', 'meta_audiences_enregistrees']) {
      const { error } = await admin.from(table).delete().eq('user_id', moi).eq('compte_id', compte).lt('vu_le', vu_le)
      if (error) throw new Error(`${table} : ${error.message}`)
    }
    return audiences.length + enregistrees.length
  }

  const LIRE: Record<Passe, (compte: string, depuis: string, jusqua: string) => Promise<number>> = { historique: lireJours, heures: lireHeures, repartitions: lireRepartitions, journal: lireJournal, repartitions_ads: lireRepartitionsAds }

  try {
    // La liste des comptes et des pages, une fois par jour.
    if (!o.forcer && vieux(listeLue, AGE.liste)) {
      const issue = await etape('liste', '', async () => (await lireListeMeta(moi, jeton)).comptes)
      if (stop(issue)) return bilan
    }

    const { data, error } = await admin.from('meta_comptes').select(COLONNES).eq('user_id', moi).eq('lu', true).eq('donne', true)
    if (error) throw new Error(`meta_comptes : ${error.message}`)
    // Le compte lu il y a le plus longtemps passe en premier.
    const comptes = (data as unknown as Compte[]).filter((c) => !o.forcer || o.forcer.includes(c.id)).sort((a, b) => (a.recent_lu_le ?? '').localeCompare(b.recent_lu_le ?? ''))

    // Premier tour : ce qui change d'heure en heure, puis ce qui se relit une fois par jour.
    // Chaque compte a ses chiffres du jour avant qu'on remonte dans le passé.
    for (const c of comptes) {
      const jour = jourDans(c.fuseau)
      // Un compte qui diffuse : ses totaux « depuis le début » se relisent chaque heure comme le reste, sinon l'écran de
      // Media buying montre des chiffres vieux de près d'un jour sur une campagne active. Un compte à l'arrêt : une fois par jour.
      const { count: allumees } = await admin.from('meta_ads').select('id', { count: 'exact', head: true }).eq('user_id', moi).eq('compte_id', c.id).eq('etat', 'ACTIVE')
      const etapes: { quoi: string; du: string | null; age: number; faire: () => Promise<number>; champs: () => Record<string, string> }[] = [
        { quoi: 'structure', du: c.structure_lue_le, age: allumees ? VIF : AGE.structure, faire: () => lireStructure(c.id), champs: () => ({ structure_lue_le: maintenant() }) },
        // Aujourd'hui et les deux jours d'avant : Meta corrige encore ses chiffres pendant ce temps.
        { quoi: 'recent', du: c.recent_lu_le, age: allumees ? VIF : AGE.recent, faire: () => lireJours(c.id, decaler(jour, -2), jour), champs: () => ({ recent_lu_le: maintenant(), lu_le: maintenant() }) },
        { quoi: 'totaux', du: c.totaux_lus_le, age: allumees ? VIF : AGE.totaux, faire: () => lireTotaux(c.id), champs: () => ({ totaux_lus_le: maintenant() }) },
        { quoi: 'heures', du: c.heures_lues_le, age: AGE.heures, faire: () => lireHeures(c.id, decaler(jour, -1), jour), champs: () => ({ heures_lues_le: maintenant() }) },
        { quoi: 'journal', du: c.journal_lu_le, age: AGE.journal, faire: () => lireJournal(c.id, decaler(jour, -3), jour), champs: () => ({ journal_lu_le: maintenant() }) },
        { quoi: 'creatifs', du: c.creatifs_lus_le, age: AGE.creatifs, faire: () => lireCreatifs(c.id), champs: () => ({ creatifs_lus_le: maintenant() }) },
        // Une fois par jour, la semaine d'avant : un résultat peut encore s'ajouter jusqu'à sept jours après le clic.
        { quoi: 'semaine', du: c.semaine_lue_le, age: AGE.semaine, faire: () => lireJours(c.id, decaler(jour, -9), decaler(jour, -3)), champs: () => ({ semaine_lue_le: maintenant() }) },
        { quoi: 'repartitions', du: c.repartitions_lues_le, age: AGE.repartitions, faire: () => lireRepartitions(c.id, decaler(jour, -9), jour), champs: () => ({ repartitions_lues_le: maintenant() }) },
        { quoi: 'repartitions_ads', du: c.repartitions_ads_lues_le, age: AGE.repartitions, faire: () => lireRepartitionsAds(c.id, decaler(jour, -9), jour, decaler(jour, -2)), champs: () => ({ repartitions_ads_lues_le: maintenant() }) },
        { quoi: 'audiences', du: c.audiences_lues_le, age: AGE.audiences, faire: () => lireAudiences(c.id), champs: () => ({ audiences_lues_le: maintenant() }) },
      ]
      for (const e of etapes) {
        if (assez()) return bilan
        if (o.forcer ? !['structure', 'recent', 'totaux'].includes(e.quoi) : !vieux(e.du, e.age)) continue
        const issue = await etape(e.quoi, c.id, async () => {
          const n = await e.faire()
          await noter(c.id, e.champs())
          return n
        })
        if (stop(issue)) return bilan
      }
    }

    if (o.forcer) return bilan

    // Deuxième tour : le passé. Un morceau par compte et par sorte de chiffres à la fois, tant qu'il reste du temps.
    const abandonnes = new Set<string>()
    const aFaire = () => comptes.flatMap((c) => PASSES.filter((p) => !c[`${p.nom}_fini`] && !abandonnes.has(`${c.id} ${p.nom}`)).map((p) => ({ c, p })))
    for (let reste = aFaire(); reste.length && !assez(); reste = aFaire()) {
      for (const { c, p } of reste) {
        if (assez()) return bilan
        const jour = jourDans(c.fuseau)
        // Pas plus loin que ce que Meta garde, ni que la création du compte.
        const garde = decaler(moisAvant(jour, p.mois), 2)
        const creation = c.cree_le ? jourDans(c.fuseau, new Date(c.cree_le)) : garde
        const borne = creation > garde ? creation : garde
        const jusqua = decaler(c[`${p.nom}_jusqua`] ?? decaler(jour, p.depart), -1)
        if (jusqua < borne) {
          await noter(c.id, { [`${p.nom}_fini`]: true })
          c[`${p.nom}_fini`] = true
          continue
        }
        let issue: Issue = 'erreur'
        for (const taille of p.morceaux) {
          const debut = decaler(jusqua, -(taille - 1))
          const depuis = debut < borne ? borne : debut
          issue = await etape(`${p.nom} ${depuis} → ${jusqua}`, c.id, async () => {
            const n = await LIRE[p.nom](c.id, depuis, jusqua)
            await noter(c.id, { [`${p.nom}_jusqua`]: depuis })
            c[`${p.nom}_jusqua`] = depuis
            return n
          })
          // Seul un échec mérite un morceau plus petit.
          if (issue !== 'erreur') break
        }
        if (stop(issue)) return bilan
        // Le plus petit morceau échoue encore : cette lecture-là attend la prochaine fois, les autres continuent.
        if (issue === 'erreur') abandonnes.add(`${c.id} ${p.nom}`)
      }
    }
    // Le journal des lectures ne garde que les trente derniers jours.
    await admin.from('meta_lectures').delete().eq('user_id', moi).lt('debut', new Date(Date.now() - 30 * 24 * HEURE).toISOString())
    return bilan
  } catch (e) {
    bilan.erreurs += 1
    await admin.from('meta_lectures').insert({ user_id: moi, quoi: 'lecture', etat: 'erreur', message: propre(e instanceof Error ? e.message : 'erreur') })
    return bilan
  } finally {
    if (!o.forcer) await admin.from('meta_connexions').update({ lecture_debut: null }).eq('user_id', moi)
  }
}

// Les mesures que Meta donne aussi quand les chiffres sont répartis.
function repartis(c: Chiffres) {
  return { depense: c.depense, impressions: c.impressions, clics: c.clics, clics_lien: c.clics_lien, resultats: c.resultats, resultat_type: c.resultat_type, actions: c.actions }
}
// Les mesures communes aux chiffres d'un jour et aux totaux.
function mesures(c: Chiffres) {
  return { ...repartis(c), couverture: c.couverture, lectures: c.lectures, vues_3s: c.vues_3s, thruplays: c.thruplays }
}
// Le détail d'une vidéo, gardé seulement jour par jour.
function video(c: Chiffres) {
  return { temps_moyen: c.temps_moyen, p25: c.p25, p50: c.p50, p75: c.p75, p95: c.p95, p100: c.p100 }
}
