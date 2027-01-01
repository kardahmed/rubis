// Lectures des projets de mes clients (« missions » en base, voir lib/missions.ts). Toujours avec ma session : la base ne
// rend que ce qui est à moi. Sans la table (migration pas encore passée), les lectures rendent du vide au lieu de casser.
import { cache } from 'react'
import { nomBudget } from './budgets'
import { estIdentifiant, listerBudgets, listerCampagnesDesBudgets, listerGroupes } from './donnees'
import { versEntreeJournal, versMission, versPage, versTache, type EntreeJournal, type Mission, type PageMission, type Tache } from './missions'
import { createClient } from './supabase/server'
import type { Campagne } from './types'

const MISSION = 'id,client_id,nom,statut,debut,fin,devis_id,facture_id,budget_id,brief,brief_publie_le,objectifs,termine_le,created_at'
const PAGE = 'id,mission_id,genre,titre,ordre,brief,echeance,blocs,videos,visuels,notes,publiee_le,partage,echeance_depart,suivi,suivi_le,vers,vient_de,publications'
// Pour les cartes et le planning (31/12/2026) : tout ce qui se suit, sans les textes (brief, détails, notes).
const PAGE_SUIVIE = 'id,mission_id,genre,titre,ordre,publiee_le,echeance,echeance_depart,suivi,suivi_le,vers,vient_de,videos,visuels,publications'
const TACHE = 'id,mission_id,page_id,titre,date,responsable,etat,cle,fait_le,reponse,reponse_fichiers,faite_par_client'

// La table n'existe pas encore : on fait comme s'il n'y avait rien.
const absente = (e: { code?: string; message: string }) => e.code === '42P01' || /does not exist|schema cache/i.test(e.message)

export type MissionComplete = Mission & { pages: PageMission[]; taches: Tache[] }
// Les numéros du devis, de la facture et du budget liés, pour les afficher.
export type LiensMission = {
  devis: { id: string; numero: string; statut: string; date: string; repondu_le: string | null } | null
  facture: { id: string; numero: string; date: string } | null
}

// Les projets d'un client, avec leurs pages (leurs vidéos et leurs visuels, sans leurs textes) et leurs tâches : pour l'onglet
// Projets de sa fiche. L'avancement d'un projet compte ses vidéos publiées et ses visuels livrés (31/12/2026).
export async function listerMissions(clientId: string): Promise<MissionComplete[]> {
  if (!estIdentifiant(clientId)) return []
  const supabase = await createClient()
  // Les projets d'un client parti dans la LLC (31/12/2026) l'y suivent : ils ne se lisent plus ici.
  const { data, error } = await supabase.from('missions').select(MISSION).eq('client_id', clientId).is('llc_client_id', null).order('debut', { ascending: false })
  if (error) {
    if (absente(error)) return []
    throw new Error(`Lecture des projets : ${error.message}`)
  }
  const missions = (data as Record<string, unknown>[]).map(versMission)
  if (!missions.length) return []
  const ids = missions.map((m) => m.id)
  const [pages, taches] = await Promise.all([
    supabase.from('mission_pages').select(PAGE_SUIVIE).in('mission_id', ids).order('ordre'),
    supabase.from('mission_taches').select(TACHE).in('mission_id', ids).order('date'),
  ])
  if (pages.error) throw new Error(`Lecture des pages : ${pages.error.message}`)
  if (taches.error) throw new Error(`Lecture des tâches : ${taches.error.message}`)
  const lesPages = (pages.data as Record<string, unknown>[]).map(versPage)
  const lesTaches = (taches.data as Record<string, unknown>[]).map(versTache)
  return missions.map((m) => ({ ...m, pages: lesPages.filter((p) => p.mission_id === m.id), taches: lesTaches.filter((t) => t.mission_id === m.id) }))
}

// Les projets des sociétés d'un groupe, pour son onglet Planning (maquettes validées le 31/12/2026) : leurs pages (vidéos,
// visuels, publications, échéance), leurs tâches, les campagnes de leur budget Ads, et le document auquel chacun est lié.
export type CampagneProjet = Campagne & { budget_ouvert: boolean; client_id: string }
export type ProjetPlanning = MissionComplete & { societe: string; campagnes: CampagneProjet[]; lie: string }
export async function listerProjetsPlanning(societes: { id: string; nom: string }[]): Promise<ProjetPlanning[]> {
  const clients = societes.filter((s) => estIdentifiant(s.id))
  if (!clients.length) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('missions')
    .select(MISSION)
    .in('client_id', clients.map((s) => s.id))
    .is('llc_client_id', null)
    .order('debut', { ascending: false })
  if (error) {
    if (absente(error)) return []
    throw new Error(`Lecture des projets : ${error.message}`)
  }
  const missions = (data as Record<string, unknown>[]).map(versMission)
  if (!missions.length) return []
  const ids = missions.map((m) => m.id)
  const uniques = (liste: (string | null)[]) => Array.from(new Set(liste.filter((x): x is string => Boolean(x))))
  const budgets = uniques(missions.map((m) => m.budget_id))
  const devisIds = uniques(missions.map((m) => m.devis_id))
  const factureIds = uniques(missions.map((m) => m.facture_id))
  const vide = Promise.resolve({ data: [] as unknown[], error: null as { message: string } | null })
  const [pages, taches, campagnes, etats, devis, factures] = await Promise.all([
    supabase.from('mission_pages').select(PAGE_SUIVIE).in('mission_id', ids).order('ordre'),
    supabase.from('mission_taches').select(TACHE).in('mission_id', ids).order('date'),
    listerCampagnesDesBudgets(budgets),
    budgets.length ? supabase.from('budgets').select('id,etat,client_id').in('id', budgets) : vide,
    devisIds.length ? supabase.from('devis').select('id,numero').in('id', devisIds) : vide,
    factureIds.length ? supabase.from('factures').select('id,numero').in('id', factureIds) : vide,
  ])
  if (pages.error) throw new Error(`Lecture des pages : ${pages.error.message}`)
  if (taches.error) throw new Error(`Lecture des tâches : ${taches.error.message}`)
  if (etats.error) throw new Error(`Lecture des budgets : ${etats.error.message}`)
  if (devis.error) throw new Error(`Lecture des devis : ${devis.error.message}`)
  if (factures.error) throw new Error(`Lecture des factures : ${factures.error.message}`)
  const lesPages = (pages.data as Record<string, unknown>[]).map(versPage)
  const lesTaches = (taches.data as Record<string, unknown>[]).map(versTache)
  const budget = new Map((etats.data as { id: string; etat: string; client_id: string }[]).map((b) => [b.id, b]))
  const numeroDevis = new Map((devis.data as { id: string; numero: string | null }[]).map((d) => [d.id, d.numero]))
  const numeroFacture = new Map((factures.data as { id: string; numero: string | null }[]).map((f) => [f.id, f.numero]))
  const nom = new Map(clients.map((s) => [s.id, s.nom]))
  return missions.map((m) => ({
    ...m,
    societe: nom.get(m.client_id) ?? '',
    pages: lesPages.filter((p) => p.mission_id === m.id),
    taches: lesTaches.filter((t) => t.mission_id === m.id),
    campagnes: m.budget_id
      ? campagnes.filter((c) => c.budget_id === m.budget_id).map((c) => ({ ...c, budget_ouvert: budget.get(c.budget_id)?.etat === 'ouvert', client_id: budget.get(c.budget_id)?.client_id ?? m.client_id }))
      : [],
    lie: m.devis_id ? (numeroDevis.get(m.devis_id) ?? 'Devis') : m.facture_id ? (numeroFacture.get(m.facture_id) ?? 'Facture en brouillon') : '',
  }))
}

// Un projet, ses pages avec leur contenu et ses tâches. Rien s'il n'est pas à moi, ou s'il n'est pas de ce client.
export const lireMission = cache(async (id: string, clientId?: string): Promise<MissionComplete | null> => {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('missions').select(MISSION).eq('id', id).maybeSingle()
  if (error) {
    if (absente(error)) return null
    throw new Error(`Lecture du projet : ${error.message}`)
  }
  if (!data) return null
  const mission = versMission(data as Record<string, unknown>)
  if (clientId && mission.client_id !== clientId) return null
  const [pages, taches] = await Promise.all([
    supabase.from('mission_pages').select(PAGE).eq('mission_id', id).order('ordre').order('created_at'),
    supabase.from('mission_taches').select(TACHE).eq('mission_id', id).order('date'),
  ])
  if (pages.error) throw new Error(`Lecture des pages : ${pages.error.message}`)
  if (taches.error) throw new Error(`Lecture des tâches : ${taches.error.message}`)
  return { ...mission, pages: (pages.data as Record<string, unknown>[]).map(versPage), taches: (taches.data as Record<string, unknown>[]).map(versTache) }
})

// Le journal d'une page (ses vidéos, ses visuels et la page elle-même), le plus récent d'abord. Sans la table : rien.
const JOURNAL = 'id,mission_id,page_id,element,quoi,avant,apres,texte,le'
export async function lireJournal(pageId: string): Promise<EntreeJournal[]> {
  if (!estIdentifiant(pageId)) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from('mission_journal').select(JOURNAL).eq('page_id', pageId).order('le', { ascending: false }).limit(1000)
  if (error) {
    if (absente(error)) return []
    throw new Error(`Lecture du journal : ${error.message}`)
  }
  return (data as Record<string, unknown>[]).map(versEntreeJournal)
}

// Le devis et la facture liés à un projet.
export async function lireLiensMission(m: Pick<Mission, 'devis_id' | 'facture_id'>): Promise<LiensMission> {
  const supabase = await createClient()
  const [devis, facture] = await Promise.all([
    m.devis_id ? supabase.from('devis').select('id,numero,statut,date,repondu_le').eq('id', m.devis_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    m.facture_id ? supabase.from('factures').select('id,numero,date').eq('id', m.facture_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ])
  if (devis.error) throw new Error(`Lecture du devis : ${devis.error.message}`)
  if (facture.error) throw new Error(`Lecture de la facture : ${facture.error.message}`)
  return { devis: (devis.data as LiensMission['devis']) ?? null, facture: (facture.data as LiensMission['facture']) ?? null }
}

// Les devis et les factures d'un client, pour choisir à quoi un projet se relie.
export type ChoixLien = { id: string; numero: string; date: string; detail: string }
export async function listerChoixLiens(clientId: string): Promise<{ devis: ChoixLien[]; factures: ChoixLien[] }> {
  if (!estIdentifiant(clientId)) return { devis: [], factures: [] }
  const supabase = await createClient()
  const [devis, factures] = await Promise.all([
    supabase.from('devis').select('id,numero,date,statut').eq('client_id', clientId).neq('statut', 'brouillon').order('date', { ascending: false }),
    supabase.from('factures').select('id,numero,date,objet').eq('client_id', clientId).order('date', { ascending: false }),
  ])
  if (devis.error) throw new Error(`Lecture des devis : ${devis.error.message}`)
  if (factures.error) throw new Error(`Lecture des factures : ${factures.error.message}`)
  const STATUT: Record<string, string> = { envoye: 'envoyé', accepte: 'accepté', refuse: 'refusé', negociation: 'en négociation' }
  return {
    devis: (devis.data as { id: string; numero: string; date: string; statut: string }[]).map((d) => ({ id: d.id, numero: d.numero, date: d.date, detail: STATUT[d.statut] ?? d.statut })),
    factures: (factures.data as { id: string; numero: string; date: string; objet: string }[]).map((f) => ({ id: f.id, numero: f.numero, date: f.date, detail: f.objet })),
  }
}

// Les mêmes choix pour toutes les sociétés d'un groupe, chacun avec le nom de la sienne : le projet est au groupe, le devis et la
// facture sont à une société.
export async function listerChoixDuGroupe(societes: { id: string; nom: string }[]): Promise<{ devis: ChoixLien[]; factures: ChoixLien[] }> {
  const tous = await Promise.all(societes.map((s) => listerChoixLiens(s.id)))
  const avec = (cle: 'devis' | 'factures') => tous.flatMap((c, i) => c[cle].map((x) => ({ ...x, detail: [societes[i].nom, x.detail].filter(Boolean).join(', ') }))).sort((a, b) => b.date.localeCompare(a.date))
  return { devis: avec('devis'), factures: avec('factures') }
}

// Les budgets Ads qu'un projet peut suivre : ceux qui vivent ou sont terminés, et le sien. Un groupe : ceux de ses sociétés.
export async function budgetsDuProjet(societes: { id: string; nom: string }[], sien: string | null): Promise<{ id: string; libelle: string }[]> {
  const ETAT: Record<string, string> = { ouvert: 'ouvert', termine: 'terminé' }
  const tous = await Promise.all(societes.map((s) => listerBudgets(s.id)))
  return tous.flatMap((l, i) =>
    l
      .filter((b) => b.etat === 'ouvert' || b.etat === 'termine' || b.id === sien)
      .map((b) => ({ id: b.id, libelle: `${nomBudget(b)}, ${ETAT[b.etat] ?? b.etat}${societes.length > 1 ? `, ${societes[i].nom}` : ''}` })),
  )
}

// Toutes mes tâches de projets, avec le projet et le client : pour le planning de tous les clients.
// Un projet de groupe est au nom du groupe (01/01/2027) : « qui_id » et « client_nom » sont alors ceux du groupe.
export type TachePlanning = Tache & { mission_nom: string; client_id: string; qui_id: string; client_nom: string; page_titre: string }
export async function listerTachesPlanning(): Promise<TachePlanning[]> {
  const supabase = await createClient()
  const [{ data: missions, error }, groupes] = await Promise.all([supabase.from('missions').select('id,nom,client_id,clients(nom,groupe_id)').eq('statut', 'en_cours'), listerGroupes()])
  if (error) {
    if (absente(error)) return []
    throw new Error(`Lecture des projets : ${error.message}`)
  }
  const lignes = missions as unknown as { id: string; nom: string; client_id: string; clients: { nom: string; groupe_id: string | null } | null }[]
  if (!lignes.length) return []
  const ids = lignes.map((m) => m.id)
  const [taches, pages] = await Promise.all([
    supabase.from('mission_taches').select(TACHE).in('mission_id', ids).order('date'),
    supabase.from('mission_pages').select('id,titre').in('mission_id', ids),
  ])
  if (taches.error) throw new Error(`Lecture des tâches : ${taches.error.message}`)
  if (pages.error) throw new Error(`Lecture des pages : ${pages.error.message}`)
  const parMission = new Map(lignes.map((m) => [m.id, m]))
  const titres = new Map((pages.data as { id: string; titre: string }[]).map((p) => [p.id, p.titre]))
  return (taches.data as Record<string, unknown>[]).map(versTache).map((t) => {
    const m = parMission.get(t.mission_id)
    const g = groupes.find((x) => x.id === m?.clients?.groupe_id)
    return { ...t, mission_nom: m?.nom ?? '', client_id: m?.client_id ?? '', qui_id: g?.id ?? m?.client_id ?? '', client_nom: g?.nom ?? m?.clients?.nom ?? '', page_titre: t.page_id ? (titres.get(t.page_id) ?? '') : 'Brief' }
  })
}

// Les projets d'un client de la LLC venu de l'auto-entreprise (31/12/2026) : leur fiche reste celle de l'auto-entreprise.
export type ProjetLlc = { id: string; nom: string; statut: 'en_cours' | 'termine'; debut: string; client_id: string }
export async function listerProjetsClientLlc(llcClientId: string): Promise<ProjetLlc[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('missions').select('id,nom,statut,debut,client_id').eq('llc_client_id', llcClientId).order('debut', { ascending: false })
  if (error) return []
  return (data ?? []) as ProjetLlc[]
}
