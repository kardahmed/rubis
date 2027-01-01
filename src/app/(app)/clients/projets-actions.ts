'use server'

// Les projets de mes clients (maquettes validées le 18/12/2026) : créer, modifier, dupliquer un projet ; son brief, ses pages,
// ses tâches, ses détails, ses vidéos et ses visuels. Tout passe par ma session : la base vérifie que tout est à moi.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { aujourdhui, ajouterJours, joursEntre } from '@/lib/calculs'
import { estIdentifiant, societesDuGroupe } from '@/lib/donnees'
import { dossierVideos, estDossierVideos } from '@/lib/depot-designer'
import { driveDisponible, noterErreurGoogle, origineSite } from '@/lib/donnees-drive'
import { contexteEnvoi } from '@/lib/donnees-envoi-publications'
import { lireMission, type MissionComplete } from '@/lib/donnees-missions'
import { estEnvoi, instantPrevu, partSeule, verifierEnvoi } from '@/lib/envoi-publications'
import { ErreurGoogle, corbeilleDrive, infosDrive, sessionEnvoiDrive } from '@/lib/google-api'
import { saisies, texte } from '@/lib/format'
import {
  BRIEF_CHAMPS,
  BRIEF_PAGE_CHAMPS,
  FORMATS_PUBLICATION,
  FORMATS_VIDEO,
  FORMATS_VISUEL,
  OBJECTIFS_VIDEO,
  PAGES_TYPES,
  PLATEFORMES,
  STATUTS_PUBLICATION,
  STATUTS_VISUEL,
  estRetourGroupe,
  lienSur,
  nouvelId,
  type Bloc,
  type EtatTache,
  type FichierVideo,
  type GenreBloc,
  type GenrePage,
  type ObjectifMission,
  type PlanVideo,
  type Publication,
  type QuoiJournal,
  type StatutVideo,
  type Video,
  type Visuel,
} from '@/lib/missions'
import { envoyerPublications } from '@/lib/moteur-publications'
import { adminClient, adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const SESSION = 'Ta session a expiré. Reconnecte-toi, puis réessaie.'
const jour = (v: FormDataEntryValue | null) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : '')
const base = (clientId: string, missionId: string) => `/clients/${clientId}/projets/${missionId}`
// Le retour après une fenêtre : une page de ce projet, l'onglet Projets de la fiche, le planning, celui d'un groupe ; sinon
// le projet.
const retourDe = (formData: FormData, clientId: string, missionId: string) => {
  const r = String(formData.get('retour') ?? '')
  const b = base(clientId, missionId)
  const permis =
    r === b || r.startsWith(`${b}?`) || r.startsWith(`${b}/visuel?`) || r.startsWith(`${b}/publication?`) || r === '/planning' || r.startsWith(`/clients/${clientId}?onglet=projets`) || estRetourGroupe(r)
  return permis && !/[\s"'<>]/.test(r) ? r : b
}
const rafraichir = (clientId: string) => {
  revalidatePath(`/clients/${clientId}`, 'layout')
  revalidatePath('/planning')
  // Le planning des groupes (31/12/2026) montre les mêmes éléments.
  revalidatePath('/(app)/clients/groupe/[id]', 'page')
}

// Le projet visé par un formulaire, s'il est à moi.
async function missionDe(formData: FormData) {
  const id = String(formData.get('mission_id') ?? '')
  return estIdentifiant(id) ? lireMission(id) : null
}

// Le journal (maquette validée le 20/12/2026) : chaque ajout, changement, report, réattribution, annulation et commentaire,
// daté, avec sa raison. Jamais côté client.
type Supabase = Awaited<ReturnType<typeof utilisateur>>['supabase']
type Note = { mission_id: string; page_id: string | null; element: string | null; quoi: QuoiJournal; avant?: string; apres?: string; texte?: string; le?: string }
// Toutes les lignes portent les mêmes colonnes : dans un envoi groupé, une colonne absente partirait vide (le jour compris).
const ligneNote = (n: Note) => ({ ...n, avant: (n.avant ?? '').slice(0, 200), apres: (n.apres ?? '').slice(0, 200), texte: (n.texte ?? '').slice(0, 2000), le: n.le ?? new Date().toISOString() })

// Ce qui se note tout seul (ajout, statut, date) : un échec n'empêche pas d'enregistrer.
async function noter(supabase: Supabase, notes: Note[]) {
  if (notes.length) await supabase.from('mission_journal').insert(notes.map(ligneNote))
}

// Ce qui porte une raison (report, réattribution, annulation) : la raison s'écrit d'abord ; si l'écriture qui suit échoue,
// elle est retirée, pour que le journal ne raconte rien qui n'a pas eu lieu.
async function noterPuis(supabase: Supabase, notes: Note[], ecrire: () => PromiseLike<{ error: unknown }>): Promise<'ok' | 'journal' | 'ecriture'> {
  const { data, error } = await supabase.from('mission_journal').insert(notes.map(ligneNote)).select('id')
  if (error || !data) return 'journal'
  const { error: e } = await ecrire()
  if (e) {
    await supabase
      .from('mission_journal')
      .delete()
      .in(
        'id',
        (data as { id: string }[]).map((x) => x.id),
      )
    return 'ecriture'
  }
  return 'ok'
}

// Le devis ou la facture choisi : « devis:<id> » ou « facture:<id> ».
function lireLien(v: FormDataEntryValue | null): { devis_id: string | null; facture_id: string | null } | null {
  const s = String(v ?? '')
  if (!s) return { devis_id: null, facture_id: null }
  const [genre, id] = s.split(':')
  if (!estIdentifiant(id ?? '')) return null
  if (genre === 'devis') return { devis_id: id, facture_id: null }
  if (genre === 'facture') return { devis_id: null, facture_id: id }
  return null
}

// ---------- Le projet ----------

// La société d'un projet de groupe (01/01/2027) : celle de son devis, de sa facture ou de son budget. Sans lien, elle ne change pas.
// Elle doit être du même groupe ; un devis et un budget de deux sociétés différentes ne vont pas ensemble.
async function societeDuProjet(supabase: Supabase, clientId: string, lien: { devis_id: string | null; facture_id: string | null }, budget: string): Promise<string | { erreur: string }> {
  const lire = async (table: 'devis' | 'factures' | 'budgets', id: string | null) => (id ? ((await supabase.from(table).select('client_id').eq('id', id).maybeSingle()).data as { client_id: string } | null)?.client_id : undefined)
  const trouvees = [...new Set((await Promise.all([lire('devis', lien.devis_id), lire('factures', lien.facture_id), lire('budgets', budget || null)])).filter((x): x is string => Boolean(x)))]
  if (!trouvees.length) return clientId
  if (trouvees.length > 1) return { erreur: 'Ce document et ce budget sont à deux sociétés différentes du groupe. Choisis-les de la même société.' }
  if (trouvees[0] === clientId || (await societesDuGroupe(clientId)).some((s) => s.id === trouvees[0])) return trouvees[0]
  return { erreur: 'Ce document n’est pas à ce client.' }
}

// Nouveau projet : son nom, ses dates, ce à quoi il se relie, et les pages de départ (la même architecture pour chaque projet).
export async function creerMission(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = { ...saisies(formData), pages: formData.getAll('pages').map(String).join(',') }
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const clientId = String(formData.get('client_id') ?? '')
  if (!estIdentifiant(clientId)) return { erreur: 'Ce client est introuvable.', valeurs }
  const nom = texte(formData.get('nom'), 120)
  if (!nom) return { erreur: 'Donne un nom au projet.', valeurs, champ: 'nom' }
  const debut = jour(formData.get('debut'))
  const fin = jour(formData.get('fin'))
  if (!debut) return { erreur: 'Choisis la date de début.', valeurs, champ: 'debut' }
  if (fin && fin < debut) return { erreur: 'La fin doit venir après le début.', valeurs, champ: 'fin' }
  const lien = lireLien(formData.get('lien'))
  if (!lien) return { erreur: 'Ce devis ou cette facture est introuvable.', valeurs }
  const budget = String(formData.get('budget_id') ?? '')
  if (budget && !estIdentifiant(budget)) return { erreur: 'Ce budget est introuvable.', valeurs }
  const societe = await societeDuProjet(supabase, clientId, lien, budget)
  if (typeof societe !== 'string') return { ...societe, valeurs }
  const genres = PAGES_TYPES.filter((p) => formData.getAll('pages').includes(p.genre))
  const { data, error } = await supabase
    .from('missions')
    .insert({ client_id: societe, nom, debut, fin: fin || null, ...lien, budget_id: budget || null })
    .select('id')
    .single()
  if (error && (error.code === '42P01' || /does not exist|schema cache/i.test(error.message))) return { erreur: 'La base des projets n’est pas encore prête. Réessaie un peu plus tard.', valeurs }
  if (error || !data) return { erreur: 'Le projet n’a pas pu être créé. Réessaie.', valeurs }
  if (genres.length) {
    const { error: e } = await supabase.from('mission_pages').insert(genres.map((p, i) => ({ mission_id: data.id, genre: p.genre, titre: p.titre, ordre: i + 1 })))
    if (e) return { erreur: 'Le projet est créé, mais ses pages n’ont pas pu l’être. Ajoute-les depuis le projet.', valeurs }
  }
  rafraichir(societe)
  redirect(base(societe, data.id))
}

// Modifier un projet : nom, dates, statut, lien, budget Ads.
export async function modifierMission(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const m = await missionDe(formData)
  if (!m) return { erreur: 'Ce projet est introuvable.', valeurs }
  const nom = texte(formData.get('nom'), 120)
  if (!nom) return { erreur: 'Donne un nom au projet.', valeurs, champ: 'nom' }
  const debut = jour(formData.get('debut'))
  const fin = jour(formData.get('fin'))
  if (!debut) return { erreur: 'Choisis la date de début.', valeurs, champ: 'debut' }
  if (fin && fin < debut) return { erreur: 'La fin doit venir après le début.', valeurs, champ: 'fin' }
  const lien = lireLien(formData.get('lien'))
  if (!lien) return { erreur: 'Ce devis ou cette facture est introuvable.', valeurs }
  const budget = String(formData.get('budget_id') ?? '')
  if (budget && !estIdentifiant(budget)) return { erreur: 'Ce budget est introuvable.', valeurs }
  const societe = await societeDuProjet(supabase, m.client_id, lien, budget)
  if (typeof societe !== 'string') return { ...societe, valeurs }
  const statut = formData.get('statut') === 'termine' ? 'termine' : 'en_cours'
  const termine_le = statut === 'termine' ? (m.termine_le ?? aujourdhui()) : null
  const { error } = await supabase
    .from('missions')
    .update({ client_id: societe, nom, debut, fin: fin || null, ...lien, budget_id: budget || null, statut, termine_le })
    .eq('id', m.id)
  if (error) return { erreur: 'Le projet n’a pas pu être modifié. Réessaie.', valeurs }
  rafraichir(m.client_id)
  if (societe !== m.client_id) rafraichir(societe)
  redirect(retourDe(formData, societe, m.id))
}

// Supprimer un projet, ses pages et ses tâches.
export async function supprimerMission(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const m = await missionDe(formData)
  if (!m) return { erreur: 'Ce projet est introuvable.' }
  if (texte(formData.get('confirmation'), 120) !== m.nom) return { erreur: 'Écris le nom du projet pour confirmer.' }
  const { error } = await supabase.from('missions').delete().eq('id', m.id)
  if (error) return { erreur: 'Le projet n’a pas pu être supprimé. Réessaie.' }
  rafraichir(m.client_id)
  redirect(`/clients/${m.client_id}?onglet=projets`)
}

// Dupliquer un projet (proposition 2) : la même architecture (brief, pages, détails, vidéos, visuels, tâches) pour une
// nouvelle saison. Les dates des tâches suivent le nouveau début ; tout repart à faire, en brouillon, sans pubs liées.
export async function dupliquerMission(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const m = await missionDe(formData)
  if (!m) return { erreur: 'Ce projet est introuvable.', valeurs }
  const nom = texte(formData.get('nom'), 120)
  if (!nom) return { erreur: 'Donne un nom au nouveau projet.', valeurs, champ: 'nom' }
  const debut = jour(formData.get('debut'))
  if (!debut) return { erreur: 'Choisis la date de début.', valeurs, champ: 'debut' }
  const decalage = joursEntre(m.debut, debut)
  const fin = m.fin ? ajouterJours(m.fin, decalage) : null
  const { data, error } = await supabase
    .from('missions')
    .insert({ client_id: m.client_id, nom, debut, fin, brief: m.brief, objectifs: m.objectifs })
    .select('id')
    .single()
  if (error || !data) return { erreur: 'Le projet n’a pas pu être dupliqué. Réessaie.', valeurs }
  const correspondance = new Map<string, string>()
  // Les traces des pages parties dans un autre projet ne se copient pas.
  for (const p of m.pages.filter((x) => x.suivi !== 'reattribuee')) {
    const { data: page, error: e } = await supabase
      .from('mission_pages')
      .insert({
        mission_id: data.id,
        genre: p.genre,
        titre: p.titre,
        ordre: p.ordre,
        brief: p.brief,
        // Une échéance ouverte repart de la première.
        echeance: (p.echeance ?? p.echeance_depart) ? ajouterJours((p.echeance ?? p.echeance_depart) as string, decalage) : null,
        blocs: p.blocs,
        // Les vidéos parties dans un autre projet restent là-bas ; les autres repartent en script, sans suivi.
        videos: p.videos
          .filter((v) => v.suivi !== 'reattribuee')
          .map((v) => {
            const prevue = v.prevue_depart ?? v.prevue
            return { ...v, statut: 'script', pubs: [], prevue: prevue ? ajouterJours(prevue, decalage) : null, prevue_depart: null, publiee_le: null, suivi: null, suivi_le: null, vers: null, vient_de: null, fichier: null }
          }),
        visuels: p.visuels
          .filter((v) => v.suivi !== 'reattribuee')
          .map((v) => {
            const date = v.date_depart ?? v.date
            return { ...v, statut: 'afaire', date: date ? ajouterJours(date, decalage) : null, date_depart: null, suivi: null, suivi_le: null, vers: null, vient_de: null, pubs: [], fichiers: [], retouche: '', depose_le: null }
          }),
      })
      .select('id')
      .single()
    if (e || !page) return { erreur: 'Le projet est créé, mais une page n’a pas pu être copiée.', valeurs }
    correspondance.set(p.id, page.id)
  }
  if (m.taches.length) {
    const { error: e } = await supabase.from('mission_taches').insert(
      m.taches.map((t) => ({
        mission_id: data.id,
        page_id: t.page_id ? (correspondance.get(t.page_id) ?? null) : null,
        titre: t.titre,
        date: ajouterJours(t.date, decalage),
        responsable: t.responsable,
        etat: t.responsable === 'client' ? 'attente' : 'afaire',
        cle: t.cle,
      })),
    )
    if (e) return { erreur: 'Le projet est créé, mais ses tâches n’ont pas pu être copiées.', valeurs }
  }
  rafraichir(m.client_id)
  redirect(base(m.client_id, data.id))
}

// ---------- Le brief ----------

export async function modifierBrief(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const m = await missionDe(formData)
  if (!m) return { erreur: 'Ce projet est introuvable.', valeurs }
  const brief = Object.fromEntries(BRIEF_CHAMPS.map(([cle]) => [cle, texte(formData.get(cle), 1200)]))
  const { error } = await supabase.from('missions').update({ brief }).eq('id', m.id)
  if (error) return { erreur: 'Le brief n’a pas pu être enregistré. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// Les objectifs chiffrés : jusqu'à 6 lignes, chacune avec ce qu'on mesure (les résultats d'un genre, ou leur coût en DA).
export async function modifierObjectifs(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const m = await missionDe(formData)
  if (!m) return { erreur: 'Ce projet est introuvable.', valeurs }
  const objectifs: ObjectifMission[] = []
  for (let i = 0; i < 6; i++) {
    const label = texte(formData.get(`label_${i}`), 80)
    const brut = String(formData.get(`cible_${i}`) ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')
    if (!label && !brut) continue
    const cible = Number(brut)
    if (!label) return { erreur: `Donne un nom à l’objectif ${i + 1}.`, valeurs }
    if (!Number.isFinite(cible) || cible <= 0) return { erreur: `L’objectif « ${label} » s’écrit en chiffres, par exemple 800.`, valeurs }
    const resultats = texte(formData.get(`resultats_${i}`), 60)
    if (!resultats) return { erreur: `Choisis ce que mesure l’objectif « ${label} ».`, valeurs }
    objectifs.push({ id: String(formData.get(`id_${i}`) || nouvelId()).slice(0, 20), label, cible, mesure: formData.get(`mesure_${i}`) === 'cout' ? 'cout' : 'resultats', resultats })
  }
  const { error } = await supabase.from('missions').update({ objectifs }).eq('id', m.id)
  if (error) return { erreur: 'Les objectifs n’ont pas pu être enregistrés. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// Publier le brief, ou une page : le client la voit dans son espace.
export async function publier(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return
  const m = await missionDe(formData)
  if (!m) return
  const page = String(formData.get('page_id') ?? '')
  const retirer = formData.get('retirer') === '1'
  const valeur = retirer ? null : aujourdhui()
  if (page) {
    if (!m.pages.some((p) => p.id === page)) return
    await supabase.from('mission_pages').update({ publiee_le: valeur }).eq('id', page)
  } else {
    await supabase.from('missions').update({ brief_publie_le: valeur }).eq('id', m.id)
  }
  rafraichir(m.client_id)
}

// ---------- Les pages ----------

// Ajouter une page : une des pages types qui manque, ou une page libre avec son titre.
export async function ajouterPage(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const m = await missionDe(formData)
  if (!m) return { erreur: 'Ce projet est introuvable.', valeurs }
  const genre = (['marketing', 'ads', 'creatives', 'design', 'publications', 'libre'] as GenrePage[]).find((g) => g === formData.get('genre'))
  if (!genre) return { erreur: 'Choisis la page à ajouter.', valeurs }
  const titre = genre === 'libre' ? texte(formData.get('titre'), 80) : (PAGES_TYPES.find((p) => p.genre === genre)?.titre ?? '')
  if (!titre) return { erreur: 'Donne un titre à la page.', valeurs, champ: 'titre' }
  const ordre = Math.max(0, ...m.pages.map((p) => p.ordre)) + 1
  const { data, error } = await supabase.from('mission_pages').insert({ mission_id: m.id, genre, titre, ordre }).select('id').single()
  if (error || !data) return { erreur: 'La page n’a pas pu être ajoutée. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(`${base(m.client_id, m.id)}?page=${data.id}`)
}

// Le brief d'une page, son titre et son échéance.
export async function modifierPage(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  if (!m || !page) return { erreur: 'Cette page est introuvable.', valeurs }
  const titre = texte(formData.get('titre'), 80)
  if (!titre) return { erreur: 'Donne un titre à la page.', valeurs, champ: 'titre' }
  const brief = Object.fromEntries(BRIEF_PAGE_CHAMPS.map(([cle]) => [cle, texte(formData.get(cle), 1200)]))
  const echeance = jour(formData.get('echeance'))
  const { error } = await supabase.from('mission_pages').update({ titre, brief, echeance: echeance || null }).eq('id', page.id)
  if (error) return { erreur: 'La page n’a pas pu être enregistrée. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// Supprimer une page : ses tâches restent, rattachées au brief.
export async function supprimerPage(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  if (!m || !page) return { erreur: 'Cette page est introuvable.' }
  const { error } = await supabase.from('mission_pages').delete().eq('id', page.id)
  if (error) return { erreur: 'La page n’a pas pu être supprimée. Réessaie.' }
  rafraichir(m.client_id)
  redirect(base(m.client_id, m.id))
}

// Les notes internes d'une page, enregistrées en quittant la zone de saisie. Jamais côté client.
export async function enregistrerNotes(missionId: string, pageId: string, notes: string): Promise<{ ok: boolean }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi || !estIdentifiant(missionId) || !estIdentifiant(pageId)) return { ok: false }
  const m = await lireMission(missionId)
  if (!m?.pages.some((p) => p.id === pageId)) return { ok: false }
  const { error } = await supabase.from('mission_pages').update({ notes: texte(notes, 4000) }).eq('id', pageId)
  if (error) return { ok: false }
  revalidatePath(`/clients/${m.client_id}`, 'layout')
  return { ok: true }
}

// ---------- Les tâches ----------

// Ajouter ou modifier une tâche : son titre, sa page, sa date, qui la fait, son état, étape clé ou non.
export async function enregistrerTache(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const m = await missionDe(formData)
  if (!m) return { erreur: 'Ce projet est introuvable.', valeurs }
  const id = String(formData.get('id') ?? '')
  const avant = id ? m.taches.find((t) => t.id === id) : undefined
  if (id && !avant) return { erreur: 'Cette tâche est introuvable.', valeurs }
  const titre = texte(formData.get('titre'), 120)
  if (!titre) return { erreur: 'Donne un titre à la tâche.', valeurs, champ: 'titre' }
  const date = jour(formData.get('date'))
  if (!date) return { erreur: 'Choisis la date de la tâche.', valeurs, champ: 'date' }
  const page = String(formData.get('page_id') ?? '')
  if (page && !m.pages.some((p) => p.id === page)) return { erreur: 'Cette page est introuvable.', valeurs }
  const responsable = formData.get('responsable') === 'client' ? 'client' : 'moi'
  const etat = (['afaire', 'encours', 'attente', 'fait'] as EtatTache[]).find((e) => e === formData.get('etat')) ?? 'afaire'
  const champs = {
    titre,
    date,
    page_id: page || null,
    responsable,
    etat,
    cle: formData.get('cle') === 'on',
    fait_le: etat === 'fait' ? (avant?.fait_le ?? new Date().toISOString()) : null,
    // Rouverte : la réponse du client reste visible, mais la tâche n'est plus faite.
    ...(etat !== 'fait' && avant?.faite_par_client ? { faite_par_client: false } : {}),
  }
  const { error } = avant ? await supabase.from('mission_taches').update(champs).eq('id', avant.id) : await supabase.from('mission_taches').insert({ mission_id: m.id, ...champs })
  if (error) return { erreur: 'La tâche n’a pas pu être enregistrée. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

export async function supprimerTache(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const m = await missionDe(formData)
  const t = m?.taches.find((x) => x.id === formData.get('id'))
  if (!m || !t) return { erreur: 'Cette tâche est introuvable.' }
  const { error } = await supabase.from('mission_taches').delete().eq('id', t.id)
  if (error) return { erreur: 'La tâche n’a pas pu être supprimée. Réessaie.' }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// ---------- Les détails d'une page : texte, image, fichier, lien ----------

export async function enregistrerBloc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  if (!m || !page) return { erreur: 'Cette page est introuvable.', valeurs }
  const genre = (['texte', 'image', 'fichier', 'lien'] as GenreBloc[]).find((g) => g === formData.get('genre')) ?? 'texte'
  const titre = texte(formData.get('titre'), 120)
  const contenu = texte(formData.get('texte'), 4000)
  const url = texte(formData.get('url'), 500)
  if (genre === 'texte' && !contenu && !titre) return { erreur: 'Écris le texte.', valeurs, champ: 'texte' }
  if (genre !== 'texte' && !lienSur(url)) return { erreur: 'Colle une adresse qui commence par https://.', valeurs, champ: 'url' }
  const id = String(formData.get('id') ?? '')
  const bloc: Bloc = { id: id || nouvelId(), genre, titre, texte: genre === 'texte' ? contenu : '', url: genre === 'texte' ? '' : url }
  const blocs = id ? page.blocs.map((b) => (b.id === id ? bloc : b)) : [...page.blocs, bloc]
  if (id && !page.blocs.some((b) => b.id === id)) return { erreur: 'Ce bloc est introuvable.', valeurs }
  const { error } = await supabase.from('mission_pages').update({ blocs }).eq('id', page.id)
  if (error) return { erreur: 'Le bloc n’a pas pu être enregistré. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

export async function supprimerBloc(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  const id = String(formData.get('id') ?? '')
  if (!m || !page || !page.blocs.some((b) => b.id === id)) return { erreur: 'Ce bloc est introuvable.' }
  const { error } = await supabase.from('mission_pages').update({ blocs: page.blocs.filter((b) => b.id !== id) }).eq('id', page.id)
  if (error) return { erreur: 'Le bloc n’a pas pu être supprimé. Réessaie.' }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// ---------- Stratégie créatives : les vidéos ----------

export async function enregistrerVideo(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  if (!m || !page) return { erreur: 'Cette page est introuvable.', valeurs }
  const titre = texte(formData.get('titre'), 120)
  if (!titre) return { erreur: 'Donne un titre à la vidéo.', valeurs, champ: 'titre' }
  const format = FORMATS_VIDEO.find((f) => f === formData.get('format')) ?? FORMATS_VIDEO[0]
  const objectif = OBJECTIFS_VIDEO.find((o) => o === formData.get('objectif')) ?? ''
  const statut = (['script', 'prete', 'publiee'] as StatutVideo[]).find((s) => s === formData.get('statut')) ?? 'script'
  const duree = parseInt(String(formData.get('duree') ?? ''), 10)
  const plans: PlanVideo[] = []
  for (let i = 0; i < 20; i++) {
    const p = { temps: texte(formData.get(`temps_${i}`), 20), image: texte(formData.get(`image_${i}`), 400), voix: texte(formData.get(`voix_${i}`), 400) }
    if (p.temps || p.image || p.voix) plans.push(p)
  }
  const id = String(formData.get('id') ?? '')
  const avant = id ? page.videos.find((v) => v.id === id) : undefined
  if (id && !avant) return { erreur: 'Cette vidéo est introuvable.', valeurs }
  const prevue = jour(formData.get('prevue')) || null
  const publiee = jour(formData.get('publiee_le')) || null
  const video: Video = {
    id: avant?.id ?? nouvelId(),
    titre,
    format,
    duree: Number.isFinite(duree) && duree > 0 ? Math.min(duree, 600) : null,
    objectif,
    statut,
    plans,
    cta: texte(formData.get('cta'), 200),
    musique: texte(formData.get('musique'), 200),
    pubs: avant?.pubs ?? [],
    prevue,
    prevue_depart: avant?.prevue_depart ?? null,
    // Publiée sans date : aujourd'hui.
    publiee_le: statut === 'publiee' ? (publiee ?? avant?.publiee_le ?? aujourdhui()) : null,
    suivi: avant?.suivi ?? null,
    suivi_le: avant?.suivi_le ?? null,
    vers: avant?.vers ?? null,
    vient_de: avant?.vient_de ?? null,
    fichier: avant?.fichier ?? null,
  }
  const videos = avant ? page.videos.map((v) => (v.id === avant.id ? video : v)) : [...page.videos, video]
  const { error } = await supabase.from('mission_pages').update({ videos }).eq('id', page.id)
  if (error) return { erreur: 'La vidéo n’a pas pu être enregistrée. Réessaie.', valeurs }
  const ici = { mission_id: m.id, page_id: page.id, element: video.id }
  const notes: Note[] = []
  if (!avant) notes.push({ ...ici, quoi: 'ajout', apres: statut })
  else {
    if (avant.statut !== statut) notes.push({ ...ici, quoi: 'statut', avant: avant.statut, apres: statut })
    if ((avant.prevue ?? '') !== (prevue ?? '')) notes.push({ ...ici, quoi: 'date', avant: avant.prevue ?? '', apres: prevue ?? '' })
  }
  await noter(supabase, notes)
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// Une publication programmée avec cette vidéo : la supprimer, l'annuler ou la déplacer la ferait échouer à son heure.
function programmeeAvec(m: MissionComplete, pageId: string, videoId: string, autoSeulement = false): string | null {
  const p = m.pages
    .filter((x) => x.genre === 'publications' && !x.suivi)
    .flatMap((x) => x.publications)
    .find((x) => x.statut === 'programmee' && x.contenu?.genre === 'video' && x.contenu.page === pageId && x.contenu.id === videoId && (!autoSeulement || partSeule(x)))
  return p ? `Une publication est programmée${p.date ? ` le ${p.date.slice(8, 10)}/${p.date.slice(5, 7)}` : ''} avec cette vidéo : supprime-la ou repasse-la en « Prête » d’abord.` : null
}

// Dupliquer : le même script, à côté, pour faire une variante. Sans date, sans pubs et sans vidéo finale.
export async function dupliquerVideo(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return
  const cible = await videoDe(formData)
  if (!cible || cible.video.suivi === 'reattribuee') return
  const { m, page, video } = cible
  const copie: Video = {
    ...video,
    id: nouvelId(),
    titre: `${video.titre.slice(0, 112)} (copie)`,
    statut: 'script',
    pubs: [],
    prevue: null,
    prevue_depart: null,
    publiee_le: null,
    suivi: null,
    suivi_le: null,
    vers: null,
    vient_de: null,
    fichier: null,
  }
  const { error } = await supabase
    .from('mission_pages')
    .update({ videos: page.videos.flatMap((v) => (v.id === video.id ? [v, copie] : [v])) })
    .eq('id', page.id)
  if (error) return
  await noter(supabase, [{ mission_id: m.id, page_id: page.id, element: copie.id, quoi: 'ajout', apres: 'script' }])
  rafraichir(m.client_id)
}

export async function supprimerVideo(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  const id = String(formData.get('id') ?? '')
  const video = page?.videos.find((v) => v.id === id)
  if (!m || !page || !video) return { erreur: 'Cette vidéo est introuvable.' }
  const prise = programmeeAvec(m, page.id, id)
  if (prise) return { erreur: prise }
  const { error } = await supabase.from('mission_pages').update({ videos: page.videos.filter((v) => v.id !== id) }).eq('id', page.id)
  if (error) return { erreur: 'La vidéo n’a pas pu être supprimée. Réessaie.' }
  await supabase.from('mission_journal').delete().eq('page_id', page.id).eq('element', id)
  // Sa vidéo finale part à la corbeille du Drive (30 jours). Partie dans un autre projet, le fichier sert là-bas : on le garde.
  if (video.fichier && video.suivi !== 'reattribuee') await corbeilleDrive(moi, video.fichier.id).catch(() => null)
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// ---------- Le suivi d'une vidéo (maquette validée le 20/12/2026) : reporter, réattribuer, annuler, commenter ----------

// La vidéo visée, encore à suivre : ni annulée, ni partie dans un autre projet.
async function videoDe(formData: FormData) {
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  const video = page?.videos.find((v) => v.id === formData.get('id'))
  return m && page && video ? { m, page, video } : null
}
const dejaSuivie = (v: Video) => (v.suivi === 'annulee' ? 'Cette vidéo est annulée.' : v.suivi === 'reattribuee' ? 'Cette vidéo est déjà dans un autre projet.' : null)
const ECHEC_JOURNAL = 'La raison n’a pas pu être notée. Rien n’a changé. Réessaie.'

// La nouvelle date d'un report, ou « Date ouverte » (décidé le 20/12/2026) : la nouvelle date n'est pas encore fixée. Il faut
// alors une date à reporter ; la première reste gardée.
type MotsReport = { manque: string; meme: string; deja: string; rien: string }
function dateDuReport(formData: FormData, actuelle: string | null, depart: string | null, mots: MotsReport): { ok: true; date: string | null } | { ok: false; erreur: string; champ?: string } {
  if (formData.get('ouverte') === '1') return actuelle ? { ok: true, date: null } : { ok: false, erreur: depart ? mots.deja : mots.rien }
  const date = jour(formData.get('date'))
  if (!date) return { ok: false, erreur: mots.manque, champ: 'date' }
  if (date === actuelle) return { ok: false, erreur: mots.meme, champ: 'date' }
  return { ok: true, date }
}

// Reporter : une nouvelle date (ou « Date ouverte ») et la raison. Elle reste dans son projet ; la première date est gardée.
export async function reporterVideo(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const cible = await videoDe(formData)
  if (!cible) return { erreur: 'Cette vidéo est introuvable.', valeurs }
  const { m, page, video } = cible
  const deja = dejaSuivie(video) ?? (video.statut === 'publiee' ? 'Cette vidéo est déjà publiée.' : null)
  if (deja) return { erreur: deja, valeurs }
  const nouvelle = dateDuReport(formData, video.prevue, video.prevue_depart, {
    manque: 'Choisis la nouvelle date, ou coche « Date ouverte ».',
    meme: 'Choisis une autre date que celle prévue.',
    deja: 'Sa date est déjà ouverte.',
    rien: 'Elle n’a pas encore de date : il n’y a rien à reporter.',
  })
  if (!nouvelle.ok) return { erreur: nouvelle.erreur, valeurs, champ: nouvelle.champ }
  const date = nouvelle.date
  const raison = texte(formData.get('raison'), 2000)
  if (!raison) return { erreur: 'Écris la raison du report.', valeurs, champ: 'raison' }
  const videos = page.videos.map((v) => (v.id === video.id ? { ...v, prevue: date, prevue_depart: v.prevue_depart ?? v.prevue } : v))
  const r = await noterPuis(supabase, [{ mission_id: m.id, page_id: page.id, element: video.id, quoi: 'report', avant: video.prevue ?? '', apres: date ?? '', texte: raison }], () =>
    supabase.from('mission_pages').update({ videos }).eq('id', page.id),
  )
  if (r === 'journal') return { erreur: ECHEC_JOURNAL, valeurs }
  if (r === 'ecriture') return { erreur: 'La vidéo n’a pas pu être reportée. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// Réattribuer : la vidéo passe dans une page Stratégie créatives d'un autre projet du client, avec son journal. Elle reste
// visible dans son projet d'origine, marquée « Réattribuée », avec le lien vers celui qui la reçoit.
export async function reattribuerVideo(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const cible = await videoDe(formData)
  if (!cible) return { erreur: 'Cette vidéo est introuvable.', valeurs }
  const { m, page, video } = cible
  const deja = dejaSuivie(video)
  if (deja) return { erreur: deja, valeurs }
  const prise = programmeeAvec(m, page.id, video.id)
  if (prise) return { erreur: prise, valeurs }
  const versMission = String(formData.get('vers_mission') ?? '')
  const autre = estIdentifiant(versMission) && versMission !== m.id ? await lireMission(versMission, m.client_id) : null
  const versPage = autre?.pages.find((p) => p.id === formData.get('vers_page') && p.genre === 'creatives' && !p.suivi)
  if (!autre || !versPage) return { erreur: 'Choisis le projet et la page qui reçoivent la vidéo.', valeurs }
  const raison = texte(formData.get('raison'), 2000)
  if (!raison) return { erreur: 'Écris la raison de la réattribution.', valeurs, champ: 'raison' }
  const le = aujourdhui()
  const copie: Video = {
    ...video,
    id: nouvelId(),
    // Ses pubs sont celles du budget de son projet d'origine : elles y restent.
    pubs: [],
    suivi: null,
    suivi_le: null,
    vers: null,
    vient_de: { mission_id: m.id, page_id: page.id, nom: m.nom, le },
  }
  const marquee: Video = { ...video, suivi: 'reattribuee', suivi_le: le, vers: { mission_id: autre.id, page_id: versPage.id, nom: autre.nom, le } }
  // Son journal la suit : copié dans la page qui la reçoit, avec son arrivée.
  const { data: passe, error: e } = await supabase.from('mission_journal').select('quoi,avant,apres,texte,le').eq('page_id', page.id).eq('element', video.id)
  if (e) return { erreur: ECHEC_JOURNAL, valeurs }
  const notes: Note[] = [
    ...(passe as Pick<Note, 'quoi' | 'avant' | 'apres' | 'texte' | 'le'>[]).map((n) => ({ ...n, mission_id: autre.id, page_id: versPage.id, element: copie.id })),
    { mission_id: autre.id, page_id: versPage.id, element: copie.id, quoi: 'arrivee', avant: m.nom, texte: raison },
    { mission_id: m.id, page_id: page.id, element: video.id, quoi: 'reattribution', apres: autre.nom, texte: raison },
  ]
  const r = await noterPuis(supabase, notes, async () => {
    const recue = await supabase
      .from('mission_pages')
      .update({ videos: [...versPage.videos, copie] })
      .eq('id', versPage.id)
    if (recue.error) return recue
    const partie = await supabase
      .from('mission_pages')
      .update({ videos: page.videos.map((v) => (v.id === video.id ? marquee : v)) })
      .eq('id', page.id)
    // L'origine n'a pas pu être marquée : la page qui la recevait revient comme avant.
    if (partie.error) await supabase.from('mission_pages').update({ videos: versPage.videos }).eq('id', versPage.id)
    return partie
  })
  if (r === 'journal') return { erreur: ECHEC_JOURNAL, valeurs }
  if (r === 'ecriture') return { erreur: 'La vidéo n’a pas pu être réattribuée. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// Annuler : la raison est obligatoire. Elle reste visible, barrée ; le client la voit annulée, sans la raison.
export async function annulerVideo(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const cible = await videoDe(formData)
  if (!cible) return { erreur: 'Cette vidéo est introuvable.', valeurs }
  const { m, page, video } = cible
  const deja = dejaSuivie(video)
  if (deja) return { erreur: deja, valeurs }
  const raison = texte(formData.get('raison'), 2000)
  if (!raison) return { erreur: 'Écris la raison de l’annulation.', valeurs, champ: 'raison' }
  const prise = programmeeAvec(m, page.id, video.id)
  if (prise) return { erreur: prise, valeurs }
  const videos = page.videos.map((v) => (v.id === video.id ? { ...v, suivi: 'annulee' as const, suivi_le: aujourdhui() } : v))
  const r = await noterPuis(supabase, [{ mission_id: m.id, page_id: page.id, element: video.id, quoi: 'annulation', texte: raison }], () =>
    supabase.from('mission_pages').update({ videos }).eq('id', page.id),
  )
  if (r === 'journal') return { erreur: ECHEC_JOURNAL, valeurs }
  if (r === 'ecriture') return { erreur: 'La vidéo n’a pas pu être annulée. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// ---------- Le suivi d'une page entière (menu ⋯ de la page, maquette validée le 20/12/2026) ----------

// La page visée, encore à suivre : ni annulée, ni partie dans un autre projet.
async function pageDe(formData: FormData) {
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  return m && page ? { m, page } : null
}
const pageDejaSuivie = (p: { suivi: string | null }) => (p.suivi === 'annulee' ? 'Cette page est annulée.' : p.suivi === 'reattribuee' ? 'Cette page est déjà dans un autre projet.' : null)

// Reporter une page : une nouvelle échéance (ou « Date ouverte ») et la raison ; la première échéance est gardée.
export async function reporterPage(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const cible = await pageDe(formData)
  if (!cible) return { erreur: 'Cette page est introuvable.', valeurs }
  const { m, page } = cible
  const deja = pageDejaSuivie(page)
  if (deja) return { erreur: deja, valeurs }
  const nouvelle = dateDuReport(formData, page.echeance, page.echeance_depart, {
    manque: 'Choisis la nouvelle échéance, ou coche « Date ouverte ».',
    meme: 'Choisis une autre date que l’échéance actuelle.',
    deja: 'Son échéance est déjà ouverte.',
    rien: 'Elle n’a pas encore d’échéance : il n’y a rien à reporter.',
  })
  if (!nouvelle.ok) return { erreur: nouvelle.erreur, valeurs, champ: nouvelle.champ }
  const date = nouvelle.date
  const raison = texte(formData.get('raison'), 2000)
  if (!raison) return { erreur: 'Écris la raison du report.', valeurs, champ: 'raison' }
  const r = await noterPuis(supabase, [{ mission_id: m.id, page_id: page.id, element: null, quoi: 'report', avant: page.echeance ?? '', apres: date ?? '', texte: raison }], () =>
    supabase
      .from('mission_pages')
      .update({ echeance: date, echeance_depart: page.echeance_depart ?? page.echeance })
      .eq('id', page.id),
  )
  if (r === 'journal') return { erreur: ECHEC_JOURNAL, valeurs }
  if (r === 'ecriture') return { erreur: 'La page n’a pas pu être reportée. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// Annuler une page : la raison est obligatoire. Elle reste visible, barrée ; le client la voit annulée, sans la raison.
export async function annulerPage(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const cible = await pageDe(formData)
  if (!cible) return { erreur: 'Cette page est introuvable.', valeurs }
  const { m, page } = cible
  const deja = pageDejaSuivie(page)
  if (deja) return { erreur: deja, valeurs }
  const raison = texte(formData.get('raison'), 2000)
  if (!raison) return { erreur: 'Écris la raison de l’annulation.', valeurs, champ: 'raison' }
  const r = await noterPuis(supabase, [{ mission_id: m.id, page_id: page.id, element: null, quoi: 'annulation', texte: raison }], () =>
    supabase.from('mission_pages').update({ suivi: 'annulee', suivi_le: aujourdhui() }).eq('id', page.id),
  )
  if (r === 'journal') return { erreur: ECHEC_JOURNAL, valeurs }
  if (r === 'ecriture') return { erreur: 'La page n’a pas pu être annulée. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// Réattribuer une page : elle passe dans un autre projet du client avec ses tâches et son journal ; une trace reste à sa
// place, marquée « Réattribuée ». Tout se fait d'un seul tenant dans la base (reattribuer_page).
export async function reattribuerPage(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const cible = await pageDe(formData)
  if (!cible) return { erreur: 'Cette page est introuvable.', valeurs }
  const { m, page } = cible
  const deja = pageDejaSuivie(page)
  if (deja) return { erreur: deja, valeurs }
  const vers = String(formData.get('vers_mission') ?? '')
  const autre = estIdentifiant(vers) && vers !== m.id ? await lireMission(vers, m.client_id) : null
  if (!autre) return { erreur: 'Choisis le projet qui reçoit la page.', valeurs }
  const raison = texte(formData.get('raison'), 2000)
  if (!raison) return { erreur: 'Écris la raison de la réattribution.', valeurs, champ: 'raison' }
  const { data, error } = await supabase.rpc('reattribuer_page', { p_page: page.id, p_vers: autre.id, p_raison: raison })
  if (error || typeof data !== 'string') return { erreur: 'La page n’a pas pu être réattribuée. Rien n’a changé. Réessaie.', valeurs }
  rafraichir(m.client_id)
  // Retour sur la trace laissée à sa place.
  redirect(`${base(m.client_id, m.id)}?page=${data}`)
}

// Un commentaire dans le journal d'une vidéo, depuis son onglet Journal (sans fenêtre).
export async function commenterVideo(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  const video = page?.videos.find((v) => v.id === formData.get('id'))
  if (!m || !page || !video) return { erreur: 'Cette vidéo est introuvable.' }
  const mot = texte(formData.get('texte'), 2000)
  if (!mot) return { erreur: 'Écris ton commentaire.' }
  const { error } = await supabase.from('mission_journal').insert(ligneNote({ mission_id: m.id, page_id: page.id, element: video.id, quoi: 'commentaire', texte: mot }))
  if (error) return { erreur: 'Le commentaire n’a pas pu être ajouté. Réessaie.' }
  revalidatePath(`/clients/${m.client_id}`, 'layout')
  return { ok: 'Ajouté' }
}

// Les pubs qui diffusent une vidéo ou un visuel (maquette validée le 22/12/2026) : choisies parmi les pubs des campagnes du
// budget du projet.
export async function lierPubs(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  const visuel = formData.get('quoi') === 'visuel'
  const id = formData.get('id')
  const trouve = visuel ? page?.visuels.some((v) => v.id === id) : page?.videos.some((v) => v.id === id)
  if (!m || !page || !trouve) return { erreur: visuel ? 'Ce visuel est introuvable.' : 'Cette vidéo est introuvable.', valeurs }
  const pubs = formData
    .getAll('pubs')
    .map(String)
    .filter((p) => /^[\w-]{1,40}$/.test(p))
    .slice(0, 30)
  const { error } = visuel
    ? await supabase.from('mission_pages').update({ visuels: page.visuels.map((v) => (v.id === id ? { ...v, pubs } : v)) }).eq('id', page.id)
    : await supabase.from('mission_pages').update({ videos: page.videos.map((v) => (v.id === id ? { ...v, pubs } : v)) }).eq('id', page.id)
  if (error) return { erreur: 'Les pubs n’ont pas pu être liées. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// ---------- Design : les visuels à faire ----------

export async function enregistrerVisuel(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  if (!m || !page) return { erreur: 'Cette page est introuvable.', valeurs }
  const contenu = texte(formData.get('texte'), 300)
  if (!contenu) return { erreur: 'Écris le texte du visuel.', valeurs, champ: 'texte' }
  const id = String(formData.get('id') ?? '')
  const avant = id ? page.visuels.find((v) => v.id === id) : undefined
  if (id && !avant) return { erreur: 'Ce visuel est introuvable.', valeurs }
  const visuel: Visuel = {
    id: avant?.id ?? nouvelId(),
    date: jour(formData.get('date')) || null,
    format: FORMATS_VISUEL.find((f) => f === formData.get('format')) ?? FORMATS_VISUEL[0],
    texte: contenu,
    statut: STATUTS_VISUEL.map(([k]) => k).find((s) => s === formData.get('statut')) ?? 'afaire',
    date_depart: avant?.date_depart ?? null,
    suivi: avant?.suivi ?? null,
    suivi_le: avant?.suivi_le ?? null,
    vers: avant?.vers ?? null,
    vient_de: avant?.vient_de ?? null,
    pubs: avant?.pubs ?? [],
    fichiers: avant?.fichiers ?? [],
    retouche: avant?.retouche ?? '',
    depose_le: avant?.depose_le ?? null,
  }
  const visuels = avant ? page.visuels.map((v) => (v.id === avant.id ? visuel : v)) : [...page.visuels, visuel]
  visuels.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
  const { error } = await supabase.from('mission_pages').update({ visuels }).eq('id', page.id)
  if (error) return { erreur: 'Le visuel n’a pas pu être enregistré. Réessaie.', valeurs }
  const ici = { mission_id: m.id, page_id: page.id, element: visuel.id }
  const notes: Note[] = []
  if (!avant) notes.push({ ...ici, quoi: 'ajout', apres: visuel.statut })
  else {
    if (avant.statut !== visuel.statut) notes.push({ ...ici, quoi: 'statut', avant: avant.statut, apres: visuel.statut })
    if ((avant.date ?? '') !== (visuel.date ?? '')) notes.push({ ...ici, quoi: 'date', avant: avant.date ?? '', apres: visuel.date ?? '' })
  }
  await noter(supabase, notes)
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

export async function supprimerVisuel(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  const id = String(formData.get('id') ?? '')
  if (!m || !page || !page.visuels.some((v) => v.id === id)) return { erreur: 'Ce visuel est introuvable.' }
  const { error } = await supabase.from('mission_pages').update({ visuels: page.visuels.filter((v) => v.id !== id) }).eq('id', page.id)
  if (error) return { erreur: 'Le visuel n’a pas pu être supprimé. Réessaie.' }
  await supabase.from('mission_journal').delete().eq('page_id', page.id).eq('element', id)
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// ---------- Le suivi d'un visuel (maquette validée le 20/12/2026), comme celui d'une vidéo ----------

async function visuelDe(formData: FormData) {
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  const visuel = page?.visuels.find((v) => v.id === formData.get('id'))
  return m && page && visuel ? { m, page, visuel } : null
}
const visuelDejaSuivi = (v: Visuel) => (v.suivi === 'annulee' ? 'Ce visuel est annulé.' : v.suivi === 'reattribuee' ? 'Ce visuel est déjà dans un autre projet.' : null)

export async function reporterVisuel(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const cible = await visuelDe(formData)
  if (!cible) return { erreur: 'Ce visuel est introuvable.', valeurs }
  const { m, page, visuel } = cible
  const deja = visuelDejaSuivi(visuel) ?? (visuel.statut === 'livre' ? 'Ce visuel est déjà livré.' : null)
  if (deja) return { erreur: deja, valeurs }
  const nouvelle = dateDuReport(formData, visuel.date, visuel.date_depart, {
    manque: 'Choisis la nouvelle date, ou coche « Date ouverte ».',
    meme: 'Choisis une autre date que celle prévue.',
    deja: 'Sa date est déjà ouverte.',
    rien: 'Il n’a pas encore de date : il n’y a rien à reporter.',
  })
  if (!nouvelle.ok) return { erreur: nouvelle.erreur, valeurs, champ: nouvelle.champ }
  const date = nouvelle.date
  const raison = texte(formData.get('raison'), 2000)
  if (!raison) return { erreur: 'Écris la raison du report.', valeurs, champ: 'raison' }
  const visuels = page.visuels.map((v) => (v.id === visuel.id ? { ...v, date, date_depart: v.date_depart ?? v.date } : v))
  visuels.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
  const r = await noterPuis(supabase, [{ mission_id: m.id, page_id: page.id, element: visuel.id, quoi: 'report', avant: visuel.date ?? '', apres: date ?? '', texte: raison }], () =>
    supabase.from('mission_pages').update({ visuels }).eq('id', page.id),
  )
  if (r === 'journal') return { erreur: ECHEC_JOURNAL, valeurs }
  if (r === 'ecriture') return { erreur: 'Le visuel n’a pas pu être reporté. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// Réattribuer : il passe dans la page Design d'un autre projet du client, avec son journal ; il reste visible ici, marqué.
export async function reattribuerVisuel(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const cible = await visuelDe(formData)
  if (!cible) return { erreur: 'Ce visuel est introuvable.', valeurs }
  const { m, page, visuel } = cible
  const deja = visuelDejaSuivi(visuel)
  if (deja) return { erreur: deja, valeurs }
  const versMission = String(formData.get('vers_mission') ?? '')
  const autre = estIdentifiant(versMission) && versMission !== m.id ? await lireMission(versMission, m.client_id) : null
  const versPage = autre?.pages.find((p) => p.id === formData.get('vers_page') && p.genre === 'design' && !p.suivi)
  if (!autre || !versPage) return { erreur: 'Choisis le projet et la page qui reçoivent le visuel.', valeurs }
  const raison = texte(formData.get('raison'), 2000)
  if (!raison) return { erreur: 'Écris la raison de la réattribution.', valeurs, champ: 'raison' }
  const le = aujourdhui()
  const copie: Visuel = { ...visuel, id: nouvelId(), suivi: null, suivi_le: null, vers: null, vient_de: { mission_id: m.id, page_id: page.id, nom: m.nom, le } }
  const marque: Visuel = { ...visuel, suivi: 'reattribuee', suivi_le: le, vers: { mission_id: autre.id, page_id: versPage.id, nom: autre.nom, le } }
  const { data: passe, error: e } = await supabase.from('mission_journal').select('quoi,avant,apres,texte,le').eq('page_id', page.id).eq('element', visuel.id)
  if (e) return { erreur: ECHEC_JOURNAL, valeurs }
  const notes: Note[] = [
    ...(passe as Pick<Note, 'quoi' | 'avant' | 'apres' | 'texte' | 'le'>[]).map((n) => ({ ...n, mission_id: autre.id, page_id: versPage.id, element: copie.id })),
    { mission_id: autre.id, page_id: versPage.id, element: copie.id, quoi: 'arrivee', avant: m.nom, texte: raison },
    { mission_id: m.id, page_id: page.id, element: visuel.id, quoi: 'reattribution', apres: autre.nom, texte: raison },
  ]
  const recus = [...versPage.visuels, copie].sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
  const r = await noterPuis(supabase, notes, async () => {
    const recue = await supabase.from('mission_pages').update({ visuels: recus }).eq('id', versPage.id)
    if (recue.error) return recue
    const partie = await supabase
      .from('mission_pages')
      .update({ visuels: page.visuels.map((v) => (v.id === visuel.id ? marque : v)) })
      .eq('id', page.id)
    if (partie.error) await supabase.from('mission_pages').update({ visuels: versPage.visuels }).eq('id', versPage.id)
    return partie
  })
  if (r === 'journal') return { erreur: ECHEC_JOURNAL, valeurs }
  if (r === 'ecriture') return { erreur: 'Le visuel n’a pas pu être réattribué. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

export async function annulerVisuel(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const cible = await visuelDe(formData)
  if (!cible) return { erreur: 'Ce visuel est introuvable.', valeurs }
  const { m, page, visuel } = cible
  const deja = visuelDejaSuivi(visuel)
  if (deja) return { erreur: deja, valeurs }
  const raison = texte(formData.get('raison'), 2000)
  if (!raison) return { erreur: 'Écris la raison de l’annulation.', valeurs, champ: 'raison' }
  const visuels = page.visuels.map((v) => (v.id === visuel.id ? { ...v, suivi: 'annulee' as const, suivi_le: aujourdhui() } : v))
  const r = await noterPuis(supabase, [{ mission_id: m.id, page_id: page.id, element: visuel.id, quoi: 'annulation', texte: raison }], () =>
    supabase.from('mission_pages').update({ visuels }).eq('id', page.id),
  )
  if (r === 'journal') return { erreur: ECHEC_JOURNAL, valeurs }
  if (r === 'ecriture') return { erreur: 'Le visuel n’a pas pu être annulé. Réessaie.', valeurs }
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// Un commentaire dans le journal d'un visuel, depuis sa fenêtre.
export async function commenterVisuel(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const cible = await visuelDe(formData)
  if (!cible) return { erreur: 'Ce visuel est introuvable.' }
  const mot = texte(formData.get('texte'), 2000)
  if (!mot) return { erreur: 'Écris ton commentaire.' }
  const { error } = await supabase.from('mission_journal').insert(ligneNote({ mission_id: cible.m.id, page_id: cible.page.id, element: cible.visuel.id, quoi: 'commentaire', texte: mot }))
  if (error) return { erreur: 'Le commentaire n’a pas pu être ajouté. Réessaie.' }
  revalidatePath(`/clients/${cible.m.client_id}`, 'layout')
  return { ok: 'Ajouté' }
}

// ---------- Valider le dépôt du designer, ou demander une retouche (maquette validée le 22/12/2026) ----------

// Les fichiers déposés me vont : le visuel est livré.
export async function validerVisuel(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const cible = await visuelDe(formData)
  if (!cible) return { erreur: 'Ce visuel est introuvable.' }
  const { m, page, visuel } = cible
  if (visuel.statut !== 'avalider' || visuel.suivi) return { erreur: 'Ce visuel n’est plus à valider.' }
  const visuels = page.visuels.map((v) => (v.id === visuel.id ? { ...v, statut: 'livre' as const, retouche: '' } : v))
  const { error } = await supabase.from('mission_pages').update({ visuels }).eq('id', page.id)
  if (error) return { erreur: 'Le visuel n’a pas pu être validé. Réessaie.' }
  await noter(supabase, [{ mission_id: m.id, page_id: page.id, element: visuel.id, quoi: 'statut', avant: 'avalider', apres: 'livre' }])
  rafraichir(m.client_id)
  return { ok: 'Validé' }
}

// Retirer un fichier déposé (22/12/2026) : il part à la corbeille du Drive (récupérable 30 jours) et quitte le visuel. Un
// visuel « À valider » sans plus aucun fichier revient « À faire ».
export async function retirerFichierVisuel(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const cible = await visuelDe(formData)
  if (!cible) return { erreur: 'Ce visuel est introuvable.' }
  const { m, page, visuel } = cible
  const fichier = visuel.fichiers.find((f) => f.id === formData.get('fichier'))
  if (!fichier) return { erreur: 'Ce fichier est déjà retiré.' }
  if (!(await driveDisponible(moi))) return { erreur: 'Drive n’est pas connecté : le fichier n’a pas pu être retiré.' }
  try {
    await corbeilleDrive(moi, fichier.id)
  } catch (e) {
    // Déjà supprimé dans Drive : il quitte simplement le visuel.
    if (!(e instanceof ErreurGoogle && e.genre === 'introuvable')) {
      await noterErreurGoogle(moi, e).catch(() => {})
      return { erreur: 'Le fichier n’a pas pu être mis à la corbeille. Réessaie.' }
    }
  }
  const fichiers = visuel.fichiers.filter((f) => f.id !== fichier.id)
  const statut = !fichiers.length && visuel.statut === 'avalider' ? ('afaire' as const) : visuel.statut
  const visuels = page.visuels.map((v) => (v.id === visuel.id ? { ...v, fichiers, statut } : v))
  const { error } = await supabase.from('mission_pages').update({ visuels }).eq('id', page.id)
  if (error) return { erreur: 'Le fichier est à la corbeille, mais le visuel n’a pas pu être mis à jour. Réessaie.' }
  if (statut !== visuel.statut) await noter(supabase, [{ mission_id: m.id, page_id: page.id, element: visuel.id, quoi: 'statut', avant: visuel.statut, apres: statut }])
  rafraichir(m.client_id)
  return {}
}

// Ce qu'il faut reprendre : le designer le lit sur son lien et dépose de nouveaux fichiers.
export async function demanderRetouche(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const cible = await visuelDe(formData)
  if (!cible) return { erreur: 'Ce visuel est introuvable.', valeurs }
  const { m, page, visuel } = cible
  if (visuel.statut !== 'avalider' || visuel.suivi) return { erreur: 'Ce visuel n’est plus à valider.', valeurs }
  const remarque = texte(formData.get('retouche'), 1000)
  if (!remarque) return { erreur: 'Écris ce qu’il faut reprendre.', valeurs, champ: 'retouche' }
  const visuels = page.visuels.map((v) => (v.id === visuel.id ? { ...v, statut: 'retouche' as const, retouche: remarque } : v))
  const { error } = await supabase.from('mission_pages').update({ visuels }).eq('id', page.id)
  if (error) return { erreur: 'La retouche n’a pas pu être demandée. Réessaie.', valeurs }
  await noter(supabase, [{ mission_id: m.id, page_id: page.id, element: visuel.id, quoi: 'statut', avant: 'avalider', apres: 'retouche', texte: remarque }])
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// ---------- Publications (maquette validée le 22/12/2026) ----------

// Une publication de la page Publications : son contenu (une vidéo ou un visuel du projet), organique ou pub, où, le format,
// quand, la légende, les hashtags, le lien ou le bouton, le statut et le lien du post.
export async function enregistrerPublication(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = { ...saisies(formData), plateformes: formData.getAll('plateformes').map(String).join(',') }
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id') && p.genre === 'publications')
  if (!m || !page) return { erreur: 'Cette page est introuvable.', valeurs }
  const id = String(formData.get('id') ?? '')
  const avant = id ? page.publications.find((p) => p.id === id) : undefined
  if (id && !avant) return { erreur: 'Cette publication est introuvable.', valeurs }
  // Le contenu : « video:<page>:<id> » ou « visuel:<page>:<id> », une vidéo ou un visuel de ce projet.
  const [genre, pageContenu, idContenu] = String(formData.get('contenu') ?? '').split(':')
  const source = m.pages.find((p) => p.id === pageContenu)
  const contenu =
    genre === 'video' && source?.genre === 'creatives' && source.videos.some((v) => v.id === idContenu)
      ? { genre: 'video' as const, page: source.id, id: idContenu }
      : genre === 'visuel' && source?.genre === 'design' && source.visuels.some((v) => v.id === idContenu)
        ? { genre: 'visuel' as const, page: source.id, id: idContenu }
        : null
  if (formData.get('contenu') && !contenu) return { erreur: 'Ce contenu n’est plus dans le projet.', valeurs, champ: 'contenu' }
  const heure = String(formData.get('heure') ?? '')
  if (heure && !/^\d{2}:\d{2}$/.test(heure)) return { erreur: 'Écris l’heure comme 19:00.', valeurs, champ: 'heure' }
  const statut = STATUTS_PUBLICATION.map(([k]) => k).find((k) => k === formData.get('statut')) ?? 'prete'
  const date = jour(formData.get('date')) || null
  const aujourd = aujourdhui()
  const publication: Publication = {
    id: avant?.id ?? nouvelId(),
    contenu,
    diffusion: formData.get('diffusion') === 'pub' ? 'pub' : 'organique',
    plateformes: PLATEFORMES.map(([k]) => k).filter((k) => formData.getAll('plateformes').includes(k)),
    format: FORMATS_PUBLICATION.find((f) => f === formData.get('format')) ?? '',
    date,
    heure,
    legende: texte(formData.get('legende'), 5000),
    hashtags: texte(formData.get('hashtags'), 500),
    lien: texte(formData.get('lien'), 300),
    statut,
    lien_post: texte(formData.get('lien_post'), 500),
    // Publiée : le jour où elle l'a été (la date prévue si elle est passée, sinon aujourd'hui), gardé ensuite.
    publiee_le: statut === 'publiee' ? (avant?.publiee_le ?? (date && date <= aujourd ? date : aujourd)) : null,
    // L'envoi (maquette validée le 31/12/2026) : une pub en dark post ne part jamais d'ici.
    envoi: formData.get('diffusion') !== 'pub' && estEnvoi(formData.get('envoi')) ? (formData.get('envoi') as 'auto' | 'main') : (avant?.envoi ?? 'main'),
    page_meta: /^\d{5,32}$/.test(String(formData.get('page_meta') ?? '')) ? String(formData.get('page_meta')) : (avant?.page_meta ?? ''),
  }
  if (publication.diffusion === 'pub') publication.envoi = 'main'
  // Programmée en automatique : rien ne doit manquer, et l'heure ne doit pas être passée.
  const auto = publication.envoi === 'auto' && publication.statut === 'programmee'
  if (auto) {
    const ctx = await contexteEnvoi(m, () => '')
    const { manque, page: pageMeta } = verifierEnvoi(ctx, { ...publication, contenu: contenu ? `${contenu.genre}:${contenu.page}:${contenu.id}` : '' })
    if (manque.length) return { erreur: `Il reste ${manque.length} ${manque.length > 1 ? 'points' : 'point'} à régler avant de programmer.`, valeurs }
    const prevu = instantPrevu(publication.date, publication.heure)
    const deja = avant && avant.envoi === 'auto' && avant.statut === 'programmee' && avant.date === publication.date && avant.heure === publication.heure
    if (!prevu || (!deja && prevu.getTime() < Date.now() - 60_000)) return { erreur: 'L’heure d’envoi est déjà passée : choisis une heure à venir.', valeurs, champ: 'heure' }
    publication.page_meta = pageMeta?.id ?? ''
  }
  const publications = avant ? page.publications.map((p) => (p.id === avant.id ? publication : p)) : [...page.publications, publication]
  const { error } = await supabase.from('mission_pages').update({ publications }).eq('id', page.id)
  if (error) return { erreur: 'La publication n’a pas pu être enregistrée. Réessaie.', valeurs }
  const ici = { mission_id: m.id, page_id: page.id, element: publication.id }
  const notes: Note[] = []
  // « auto <jour> <heure> » : le journal dit « Programmée pour le …, envoi automatique ».
  const marque = auto ? `auto ${publication.date} ${publication.heure}` : ''
  const etaitAuto = Boolean(avant && avant.envoi === 'auto' && avant.statut === 'programmee')
  if (!avant) {
    notes.push({ ...ici, quoi: 'ajout', apres: publication.statut })
    if (auto) notes.push({ ...ici, quoi: 'statut', avant: 'prete', apres: 'programmee', texte: marque, le: new Date(Date.now() + 1000).toISOString() })
  } else {
    const change = avant.statut !== publication.statut
    const replanifiee = auto && etaitAuto && (avant.date !== publication.date || avant.heure !== publication.heure)
    if (change || (auto && !etaitAuto) || replanifiee) notes.push({ ...ici, quoi: 'statut', avant: avant.statut, apres: publication.statut, texte: marque })
    else if (etaitAuto && !auto && publication.statut === 'programmee') notes.push({ ...ici, quoi: 'statut', avant: avant.statut, apres: publication.statut, texte: 'main' })
    if ((avant.date ?? '') !== (publication.date ?? '') && !replanifiee) notes.push({ ...ici, quoi: 'date', avant: avant.date ?? '', apres: publication.date ?? '' })
  }
  await noter(supabase, notes)
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

export async function supprimerPublication(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id') && p.genre === 'publications')
  const id = String(formData.get('id') ?? '')
  if (!m || !page || !page.publications.some((p) => p.id === id)) return { erreur: 'Cette publication est introuvable.' }
  const { error } = await supabase.from('mission_pages').update({ publications: page.publications.filter((p) => p.id !== id) }).eq('id', page.id)
  if (error) return { erreur: 'La publication n’a pas pu être supprimée. Réessaie.' }
  await supabase.from('mission_journal').delete().eq('page_id', page.id).eq('element', id)
  rafraichir(m.client_id)
  redirect(retourDe(formData, m.client_id, m.id))
}

// ---------- Après un échec de l'envoi automatique (maquette validée le 31/12/2026) ----------

// La publication visée, encore programmée en automatique.
async function publicationAuto(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi || !adminPret()) return null
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id') && p.genre === 'publications')
  const publication = page?.publications.find((p) => p.id === formData.get('id'))
  return m && page && publication && partSeule(publication) && publication.statut === 'programmee' ? { supabase, moi, m, page, publication } : null
}

// « Réessayer » : les échecs de cette publication s'effacent devant un nouvel essai, qui part tout de suite (même si son
// heure est passée) et continue tout seul après la réponse.
export async function reessayerEnvoi(formData: FormData) {
  const cible = await publicationAuto(formData)
  if (!cible) return
  const { moi, m, page, publication } = cible
  const prevu = instantPrevu(publication.date, publication.heure)?.toISOString()
  if (!prevu) return
  const admin = adminClient()
  const envois = () => admin.from('publication_envois')
  await envois().update({ etat: 'annule' }).eq('user_id', moi).eq('page_id', page.id).eq('publication', publication.id).eq('etat', 'echec')
  // Une ligne neuve par plateforme qui n'est pas partie : la fenêtre dit « en cours » dès maintenant, et le moteur la prend.
  // (Si un passage vient d'en créer une, l'index unique refuse la nôtre : c'est lui qui la tient.)
  const { data } = await envois().select('plateforme').eq('page_id', page.id).eq('publication', publication.id).eq('prevu_le', prevu).in('etat', ['ok', 'encours'])
  const tenues = new Set(((data ?? []) as { plateforme: string }[]).map((l) => l.plateforme))
  for (const plateforme of publication.plateformes)
    if (plateforme !== 'tiktok' && !tenues.has(plateforme)) await envois().insert({ user_id: moi, mission_id: m.id, page_id: page.id, publication: publication.id, plateforme, prevu_le: prevu })
  after(() => envoyerPublications(180_000, { page: page.id, publication: publication.id }).catch(() => undefined))
  rafraichir(m.client_id)
}

// « Passer à la main » : la publication revient au community manager (son lien la montre de nouveau), et ses échecs sont
// rangés.
export async function passerALaMain(formData: FormData) {
  const cible = await publicationAuto(formData)
  if (!cible) return
  const { supabase, moi, m, page, publication } = cible
  const { error } = await supabase
    .from('mission_pages')
    .update({ publications: page.publications.map((p) => (p.id === publication.id ? { ...p, envoi: 'main' } : p)) })
    .eq('id', page.id)
  if (error) return
  await adminClient().from('publication_envois').update({ etat: 'annule' }).eq('user_id', moi).eq('page_id', page.id).eq('publication', publication.id).in('etat', ['echec', 'encours'])
  await noter(supabase, [{ mission_id: m.id, page_id: page.id, element: publication.id, quoi: 'statut', avant: publication.statut, apres: publication.statut, texte: 'main' }])
  rafraichir(m.client_id)
}

// ---------- Partager la page Design avec le designer (proposition 3) ----------

// Crée (ou retire) le lien sans compte de la page : il ne montre que cette page, sans notes internes.
export async function partagerPage(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return
  const m = await missionDe(formData)
  const page = m?.pages.find((p) => p.id === formData.get('page_id'))
  if (!m || !page) return
  const retirer = formData.get('retirer') === '1'
  const jeton = retirer ? null : (page.partage ?? Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url'))
  await supabase.from('mission_pages').update({ partage: jeton }).eq('id', page.id)
  rafraichir(m.client_id)
}

// « Partager avec le monteur » (proposition validée le 31/12/2026), depuis la fenêtre d'une vidéo : le lien sans compte de
// la page Stratégie créatives, où le monteur dépose la vidéo finale de chaque vidéo. Appel direct : la fenêtre garde ce
// qui y est saisi.
export async function partagerAvecMonteur(d: { mission: string; page: string; retirer?: boolean }): Promise<{ jeton: string | null } | { erreur: string }> {
  const rate = { erreur: d?.retirer ? 'Le lien n’a pas pu être retiré. Réessaie.' : 'Le lien n’a pas pu être créé. Réessaie.' }
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return rate
  const m = estIdentifiant(String(d?.mission ?? '')) ? await lireMission(String(d.mission)) : null
  const page = m?.pages.find((p) => p.id === d.page && p.genre === 'creatives' && !p.suivi)
  if (!m || !page) return { erreur: 'Cette page est introuvable.' }
  const jeton = d.retirer ? null : (page.partage ?? Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url'))
  const { error } = await supabase.from('mission_pages').update({ partage: jeton }).eq('id', page.id)
  if (error) return rate
  rafraichir(m.client_id)
  return { jeton }
}

// ---------- La vidéo finale (maquette validée le 31/12/2026) ----------

// Je dépose la vidéo finale dans la fenêtre de la vidéo : le navigateur l'envoie lui-même au Drive (Clients Rubis / client /
// projet / Vidéos), puis Rubis la note sur la vidéo. C'est ce fichier que Rubis publie.
const VIDEO_FINALE_MAX = 300 * 1024 * 1024
export type OuvertureVideo = { session: string } | { erreur: string }

async function videoVisee(d: { mission: string; page: string; video: string }) {
  const { id: moi } = await utilisateur()
  if (!moi) return null
  const m = estIdentifiant(String(d?.mission ?? '')) ? await lireMission(String(d.mission)) : null
  const page = m?.pages.find((p) => p.id === d.page && p.genre === 'creatives' && !p.suivi)
  const video = page?.videos.find((v) => v.id === d.video && !v.suivi)
  return m && page && video ? { moi, m, page, video } : null
}

export async function ouvrirDepotVideo(d: { mission: string; page: string; video: string; nom: string; type: string; taille: number }): Promise<OuvertureVideo> {
  const cible = await videoVisee(d)
  if (!cible) return { erreur: 'Cette vidéo est introuvable.' }
  const { moi, m } = cible
  if (!(await driveDisponible(moi))) return { erreur: 'Drive n’est pas connecté : connecte-le dans Mes informations.' }
  const type = String(d.type ?? '')
  const taille = Number(d.taille)
  if (!/^video\/(mp4|quicktime)$/.test(type)) return { erreur: 'Dépose une vidéo en MP4 ou en MOV.' }
  if (!Number.isFinite(taille) || taille <= 0) return { erreur: 'Ce fichier est vide.' }
  if (taille > VIDEO_FINALE_MAX) return { erreur: 'La vidéo dépasse 300 Mo : Instagram la refuse.' }
  try {
    const dossier = await dossierVideos(moi, { id: m.id, nom: m.nom, client_id: m.client_id })
    return { session: await sessionEnvoiDrive(moi, { nom: String(d.nom ?? '').slice(0, 200) || 'video', type, taille, dossier }, await origineSite()) }
  } catch (e) {
    await noterErreurGoogle(moi, e).catch(() => {})
    return { erreur: 'Le dépôt n’a pas pu commencer. Réessaie.' }
  }
}

// La vidéo arrivée dans le Drive, notée sur la vidéo si elle est bien dans le dossier Vidéos du projet. Celle d'avant part à
// la corbeille du Drive (récupérable 30 jours).
export async function enregistrerDepotVideo(d: { mission: string; page: string; video: string; fichier: string; largeur: number | null; hauteur: number | null; duree: number | null }): Promise<{ erreur?: string }> {
  const cible = await videoVisee(d)
  if (!cible) return { erreur: 'Cette vidéo est introuvable.' }
  const { moi, m, page, video } = cible
  const id = typeof d.fichier === 'string' && /^[A-Za-z0-9_-]{10,120}$/.test(d.fichier) ? d.fichier : null
  if (!id) return { erreur: 'Ce fichier est introuvable.' }
  try {
    const f = await infosDrive(moi, id)
    const parent = f.parents?.[0] ? await infosDrive(moi, f.parents[0]).catch(() => null) : null
    if (f.trashed || !parent || !estDossierVideos(parent, m.id)) return { erreur: 'Ce fichier n’est pas dans le dossier du projet.' }
    const entier = (n: unknown) => (typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 20000 ? n : null)
    const taille = Number(f.size)
    const fichier: FichierVideo = {
      id: f.id,
      nom: f.name.slice(0, 200),
      type: f.mimeType.slice(0, 100),
      le: aujourdhui(),
      dossier: parent.id,
      largeur: entier(d.largeur),
      hauteur: entier(d.hauteur),
      taille: Number.isFinite(taille) && taille > 0 ? taille : null,
      duree: typeof d.duree === 'number' && Number.isFinite(d.duree) && d.duree > 0 && d.duree < 36000 ? Math.round(d.duree * 10) / 10 : null,
    }
    const { supabase } = await utilisateur()
    const { error } = await supabase
      .from('mission_pages')
      .update({ videos: page.videos.map((v) => (v.id === video.id ? { ...v, fichier } : v)) })
      .eq('id', page.id)
    if (error) return { erreur: 'La vidéo est arrivée, mais n’a pas pu être notée. Réessaie.' }
    await noter(supabase, [{ mission_id: m.id, page_id: page.id, element: video.id, quoi: 'statut', avant: video.statut, apres: video.statut, texte: video.fichier ? 'remplace' : 'depot' }])
    if (video.fichier && video.fichier.id !== f.id) await corbeilleDrive(moi, video.fichier.id).catch(() => null)
    rafraichir(m.client_id)
    return {}
  } catch (e) {
    await noterErreurGoogle(moi, e).catch(() => {})
    return { erreur: 'La vidéo n’a pas pu être notée. Réessaie.' }
  }
}

// Retirer la vidéo finale : elle part à la corbeille du Drive (récupérable 30 jours) et quitte la vidéo.
export async function retirerVideoFinale(d: { mission: string; page: string; video: string }): Promise<{ erreur?: string }> {
  const cible = await videoVisee(d)
  if (!cible) return { erreur: 'Cette vidéo est introuvable.' }
  const { moi, m, page, video } = cible
  if (!video.fichier) return {}
  const prise = programmeeAvec(m, page.id, video.id, true)
  if (prise) return { erreur: prise }
  if (!(await driveDisponible(moi))) return { erreur: 'Drive n’est pas connecté : la vidéo n’a pas pu être retirée.' }
  try {
    await corbeilleDrive(moi, video.fichier.id)
  } catch (e) {
    if (!(e instanceof ErreurGoogle && e.genre === 'introuvable')) {
      await noterErreurGoogle(moi, e).catch(() => {})
      return { erreur: 'La vidéo n’a pas pu être mise à la corbeille. Réessaie.' }
    }
  }
  const { supabase } = await utilisateur()
  const { error } = await supabase
    .from('mission_pages')
    .update({ videos: page.videos.map((v) => (v.id === video.id ? { ...v, fichier: null } : v)) })
    .eq('id', page.id)
  if (error) return { erreur: 'La vidéo est à la corbeille, mais n’a pas pu être retirée ici. Réessaie.' }
  await noter(supabase, [{ mission_id: m.id, page_id: page.id, element: video.id, quoi: 'statut', avant: video.statut, apres: video.statut, texte: 'retrait' }])
  rafraichir(m.client_id)
  return {}
}
