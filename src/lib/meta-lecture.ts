import { jetonMeta, rangerListeMeta } from './donnees-meta'
import { ErreurMeta, lireAdSetsMeta, lireAdsMeta, lireCampagnesMeta, lireChiffresMeta, lireComptesMeta, lirePagesMeta, usageMeta, type Chiffres, type LigneBase } from './meta-api'
import { adminClient } from './supabase/admin'

// Ce que Rubis lit chez Meta, et dans quel ordre. Une lecture avance par étapes courtes, chacune notée dans le journal
// des lectures. Elle s'arrête d'elle-même quand son temps est écoulé ou quand Meta demande de ralentir, et la suivante
// reprend là où celle-ci s'est arrêtée : rien n'est lu deux fois pour rien, rien n'est sauté.

const MINUTE = 60_000
const HEURE = 60 * MINUTE
// À quel âge chaque chose se relit.
const AGE = { liste: 24 * HEURE, structure: 55 * MINUTE, recent: 55 * MINUTE, semaine: 20 * HEURE, totaux: 20 * HEURE }
// Meta garde les chiffres jour par jour pendant 37 mois.
const MOIS_GARDES = 37
// L'historique se lit par morceaux, du plus récent au plus ancien. Si Meta trouve un morceau trop gros, Rubis le recoupe.
const MORCEAUX = [31, 7, 1]
// Au-delà de cette part du plafond de Meta, la lecture s'arrête et reprend plus tard.
const PLAFOND = 80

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

type Compte = {
  id: string
  fuseau: string
  cree_le: string | null
  structure_lue_le: string | null
  recent_lu_le: string | null
  semaine_lue_le: string | null
  totaux_lus_le: string | null
  historique_jusqua: string | null
  historique_fini: boolean
}
type Issue = 'ok' | 'erreur' | 'limite' | 'jeton'
export type Bilan = { etat: 'ok' | 'reconnecter' | 'limite' | 'occupe'; etapes: number; erreurs: number }

export async function lireToutMeta(moi: string, budgetMs = 30_000): Promise<Bilan> {
  const admin = adminClient()
  const fin = Date.now() + budgetMs
  const jeton = await jetonMeta(moi)
  if (!jeton) return { etat: 'reconnecter', etapes: 0, erreurs: 0 }

  // Une seule lecture à la fois. Un verrou laissé par une lecture interrompue saute au bout de six minutes.
  const depart = new Date()
  const perime = new Date(depart.getTime() - 6 * MINUTE).toISOString()
  const { data: pris } = await admin.from('meta_connexions').update({ lecture_debut: depart.toISOString() }).eq('user_id', moi).or(`lecture_debut.is.null,lecture_debut.lt.${perime}`).select('liste_lue_le')
  if (!pris?.length) return { etat: 'occupe', etapes: 0, erreurs: 0 }

  const bilan: Bilan = { etat: 'ok', etapes: 0, erreurs: 0 }
  const assez = () => Date.now() >= fin || usageMeta() >= PLAFOND

  // Une étape : elle se fait, puis s'écrit dans le journal avec sa durée, son nombre de lignes, et l'erreur de Meta s'il y en a une.
  const etape = async (quoi: string, compte: string, faire: () => Promise<number>): Promise<Issue> => {
    const debut = Date.now()
    let issue: Issue = 'ok'
    let lignes = 0
    let message = ''
    try {
      lignes = await faire()
    } catch (e) {
      if (e instanceof ErreurMeta) {
        issue = e.genre === 'limite' ? 'limite' : e.genre === 'jeton' ? 'jeton' : 'erreur'
        message = `${e.code}${e.sous ? `/${e.sous}` : ''} ${e.message}`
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

  const ranger = async (table: string, lignes: LigneBase[], conflit: string, garder = false) => {
    for (let i = 0; i < lignes.length; i += 500) {
      const { error } = await admin.from(table).upsert(lignes.slice(i, i + 500), { onConflict: conflit, ignoreDuplicates: garder })
      if (error) throw new Error(`${table} : ${error.message}`)
    }
  }
  const noter = async (compte: string, champs: Record<string, string | boolean | null>) => {
    const { error } = await admin.from('meta_comptes').update(champs).eq('user_id', moi).eq('id', compte)
    if (error) throw new Error(`meta_comptes : ${error.message}`)
  }

  // Campagnes, ad sets et pubs d'un compte, tels qu'ils sont maintenant.
  const lireStructure = async (compte: string) => {
    const vu_le = new Date().toISOString()
    const avec = (lignes: LigneBase[]) => lignes.map((l) => ({ user_id: moi, ...l, vu_le }))
    const campagnes = await lireCampagnesMeta(jeton, compte)
    await ranger('meta_campagnes', avec(campagnes), 'user_id,id')
    const adsets = await lireAdSetsMeta(jeton, compte)
    await ranger('meta_adsets', avec(adsets), 'user_id,id')
    const ads = await lireAdsMeta(jeton, compte)
    await ranger('meta_ads', avec(ads), 'user_id,id')
    return campagnes.length + adsets.length + ads.length
  }

  // Les chiffres jour par jour, pub par pub, entre deux jours (compris).
  const lireJours = async (compte: string, depuis: string, jusqua: string) => {
    const chiffres = (await lireChiffresMeta(jeton, compte, { niveau: 'ad', depuis, jusqua, parJour: true })).filter((c) => c.ad_id && /^\d{4}-\d{2}-\d{2}$/.test(c.debut))
    const lu_le = new Date().toISOString()
    await ranger(
      'meta_jours',
      chiffres.map((c) => ({ user_id: moi, ad_id: c.ad_id, jour: c.debut, compte_id: compte, campagne_id: c.campagne_id, adset_id: c.adset_id, ...mesures(c), temps_moyen: c.temps_moyen, p25: c.p25, p50: c.p50, p75: c.p75, p95: c.p95, p100: c.p100, lu_le })),
      'user_id,ad_id,jour',
    )
    // Une pub supprimée chez Meta a encore des chiffres : elle garde au moins son nom, sans écraser ce qui est déjà connu.
    const unique = (cle: (c: Chiffres) => string, ligne: (c: Chiffres) => LigneBase) => [...new Map(chiffres.filter((c) => cle(c)).map((c) => [cle(c), { user_id: moi, compte_id: compte, ...ligne(c) }])).values()]
    await ranger('meta_campagnes', unique((c) => c.campagne_id, (c) => ({ id: c.campagne_id, nom: c.campagne_nom })), 'user_id,id', true)
    await ranger('meta_adsets', unique((c) => c.adset_id, (c) => ({ id: c.adset_id, campagne_id: c.campagne_id, nom: c.adset_nom })), 'user_id,id', true)
    await ranger('meta_ads', unique((c) => c.ad_id, (c) => ({ id: c.ad_id, campagne_id: c.campagne_id, adset_id: c.adset_id, nom: c.ad_nom })), 'user_id,id', true)
    return chiffres.length
  }

  // Les totaux depuis le début, aux trois niveaux : c'est là que se lit la couverture.
  const lireTotaux = async (compte: string) => {
    const lu_le = new Date().toISOString()
    let lignes = 0
    for (const [niveau, nom, cle] of [['campaign', 'campagne', 'campagne_id'], ['adset', 'adset', 'adset_id'], ['ad', 'ad', 'ad_id']] as const) {
      const chiffres = (await lireChiffresMeta(jeton, compte, { niveau })).filter((c) => c[cle])
      await ranger('meta_totaux', chiffres.map((c) => ({ user_id: moi, niveau: nom, id: c[cle], compte_id: compte, ...mesures(c), debut: c.debut || null, fin: c.fin || null, lu_le })), 'user_id,niveau,id')
      lignes += chiffres.length
    }
    return lignes
  }

  try {
    // La liste des comptes et des pages, une fois par jour.
    if (vieux((pris[0] as { liste_lue_le: string | null }).liste_lue_le, AGE.liste)) {
      const issue = await etape('liste', '', async () => (await lireListeMeta(moi, jeton)).comptes)
      if (stop(issue)) return bilan
    }

    const { data, error } = await admin.from('meta_comptes').select('id,fuseau,cree_le,structure_lue_le,recent_lu_le,semaine_lue_le,totaux_lus_le,historique_jusqua,historique_fini').eq('user_id', moi).eq('lu', true).eq('donne', true)
    if (error) throw new Error(`meta_comptes : ${error.message}`)
    // Le compte lu il y a le plus longtemps passe en premier.
    const comptes = (data as Compte[]).sort((a, b) => (a.recent_lu_le ?? '').localeCompare(b.recent_lu_le ?? ''))

    // Premier tour : ce qui change d'heure en heure. Chaque compte a ses chiffres du jour avant qu'on remonte dans le passé.
    for (const c of comptes) {
      if (assez()) return bilan
      const jour = jourDans(c.fuseau)
      if (vieux(c.structure_lue_le, AGE.structure)) {
        const issue = await etape('structure', c.id, async () => {
          const n = await lireStructure(c.id)
          await noter(c.id, { structure_lue_le: new Date().toISOString() })
          return n
        })
        if (stop(issue)) return bilan
      }
      if (!assez() && vieux(c.recent_lu_le, AGE.recent)) {
        // Aujourd'hui et les deux jours d'avant : Meta corrige encore ses chiffres pendant ce temps.
        const issue = await etape('recent', c.id, async () => {
          const n = await lireJours(c.id, decaler(jour, -2), jour)
          await noter(c.id, { recent_lu_le: new Date().toISOString(), lu_le: new Date().toISOString() })
          return n
        })
        if (stop(issue)) return bilan
      }
      if (!assez() && vieux(c.semaine_lue_le, AGE.semaine)) {
        // Une fois par jour, la semaine d'avant : un résultat peut encore s'ajouter jusqu'à sept jours après le clic.
        const issue = await etape('semaine', c.id, async () => {
          const n = await lireJours(c.id, decaler(jour, -9), decaler(jour, -3))
          await noter(c.id, { semaine_lue_le: new Date().toISOString() })
          return n
        })
        if (stop(issue)) return bilan
      }
      if (!assez() && vieux(c.totaux_lus_le, AGE.totaux)) {
        const issue = await etape('totaux', c.id, async () => {
          const n = await lireTotaux(c.id)
          await noter(c.id, { totaux_lus_le: new Date().toISOString() })
          return n
        })
        if (stop(issue)) return bilan
      }
    }

    // Deuxième tour : l'historique, un morceau par compte à la fois, tant qu'il reste du temps.
    let reste = comptes.filter((c) => !c.historique_fini)
    while (reste.length && !assez()) {
      for (const c of reste) {
        if (assez()) return bilan
        const jour = jourDans(c.fuseau)
        // Pas plus loin que ce que Meta garde, ni que la création du compte.
        const garde = decaler(moisAvant(jour, MOIS_GARDES), 2)
        const creation = c.cree_le ? jourDans(c.fuseau, new Date(c.cree_le)) : garde
        const borne = creation > garde ? creation : garde
        const jusqua = decaler(c.historique_jusqua ?? decaler(jour, -9), -1)
        if (jusqua < borne) {
          await noter(c.id, { historique_fini: true })
          c.historique_fini = true
          continue
        }
        let issue: Issue = 'erreur'
        for (const taille of MORCEAUX) {
          const debut = decaler(jusqua, -(taille - 1))
          const depuis = debut < borne ? borne : debut
          issue = await etape(`historique ${depuis} → ${jusqua}`, c.id, async () => {
            const n = await lireJours(c.id, depuis, jusqua)
            await noter(c.id, { historique_jusqua: depuis })
            c.historique_jusqua = depuis
            return n
          })
          // Seule une erreur de Meta sur la taille de la demande mérite un morceau plus petit.
          if (issue !== 'erreur') break
        }
        if (stop(issue)) return bilan
        // Un morceau d'un seul jour qui échoue encore : ce compte attend la prochaine lecture, les autres continuent.
        if (issue === 'erreur') c.historique_fini = true
      }
      reste = reste.filter((c) => !c.historique_fini)
    }
    // Le journal ne garde que les trente derniers jours.
    await admin.from('meta_lectures').delete().eq('user_id', moi).lt('debut', new Date(Date.now() - 30 * 24 * HEURE).toISOString())
    return bilan
  } catch (e) {
    bilan.erreurs += 1
    await admin.from('meta_lectures').insert({ user_id: moi, quoi: 'lecture', etat: 'erreur', message: propre(e instanceof Error ? e.message : 'erreur') })
    return bilan
  } finally {
    await admin.from('meta_connexions').update({ lecture_debut: null }).eq('user_id', moi)
  }
}

// Les mesures communes aux chiffres d'un jour et aux totaux.
function mesures(c: Chiffres) {
  return {
    depense: c.depense,
    impressions: c.impressions,
    couverture: c.couverture,
    clics: c.clics,
    clics_lien: c.clics_lien,
    resultats: c.resultats,
    resultat_type: c.resultat_type,
    lectures: c.lectures,
    vues_3s: c.vues_3s,
    thruplays: c.thruplays,
    actions: c.actions,
  }
}
