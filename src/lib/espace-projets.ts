// Les projets vus par le client (maquettes validées le 18/12/2026) : seulement ce qui est publié, sans mes notes internes, sans
// mes tâches (les siennes et les étapes clés seulement). L'avancement compte toutes les tâches. Lu par la fonction
// espace_projets de la base ; dans la vue client de sa fiche, par espace_vue.
import { cache } from 'react'
import { versBlocs, versBriefMission, versBriefPage, versFichiers, versObjectifs, versPublications, versVideos, versVisuels, type Bloc, type BriefMission, type BriefPage, type EtatTache, type FichierReponse, type GenrePage, type ObjectifMission, type Publication, type Video, type Visuel } from './missions'
import { createClient } from './supabase/server'
import { clientVu } from './vue-client'

// Une publication datée de la page Publications, vue par le client (maquette du 27/12/2026) : sans la légende, les hashtags
// ni le lien du média ; le titre de son contenu vient de la base.
export type PublicationClient = Publication & { titre: string; trace: string }
// suivi : une page annulée reste visible du client, barrée, sans la raison (maquette validée le 20/12/2026).
export type PageClient = { id: string; genre: GenrePage; titre: string; ordre: number; publiee_le: string; brief: BriefPage; echeance: string | null; blocs: Bloc[]; videos: Video[]; visuels: Visuel[]; publications: PublicationClient[]; annulee: boolean }
export type TacheClient = { id: string; titre: string; date: string; etat: EtatTache; cle: boolean; responsable: 'moi' | 'client'; fait_le: string | null; reponse: string; reponse_fichiers: FichierReponse[] }
export type ProjetClient = {
  id: string
  nom: string
  statut: 'en_cours' | 'termine'
  debut: string
  fin: string | null
  termine_le: string | null
  budget_id: string | null
  devis: string | null
  devis_date: string | null
  devis_accepte_le: string | null
  facture: string | null
  fait: number
  total: number
  // Rien tant que le brief n'est pas publié ; le jour où il l'a été.
  brief: BriefMission | null
  brief_publie_le: string | null
  // La société du groupe à qui est ce projet.
  societe: string
  objectifs: ObjectifMission[]
  pages: PageClient[]
  taches: TacheClient[]
}

type Brut = Record<string, unknown>
const jour = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null)
const texte = (v: unknown) => (typeof v === 'string' ? v : null)

// Seulement les publications datées, chacune avec le titre de son contenu (une ligne sans contenu : « Publication »).
const versPublicationsClient = (v: unknown): PublicationClient[] => {
  const brutes = Array.isArray(v) ? (v as Brut[]) : []
  return versPublications(brutes)
    .map((x, i) => ({
      ...x,
      contenu: null,
      legende: '',
      hashtags: '',
      lien: '',
      lien_post: x.statut === 'publiee' && /^https:\/\//.test(x.lien_post) ? x.lien_post : '',
      titre: String(brutes[i]?.titre ?? '').slice(0, 120) || 'Publication',
      trace: String(brutes[i]?.trace ?? '').slice(0, 140),
    }))
    .filter((x) => x.date)
}

const versProjet = (p: Brut): ProjetClient => ({
  id: String(p.id),
  nom: String(p.nom ?? ''),
  statut: p.statut === 'termine' ? 'termine' : 'en_cours',
  debut: String(p.debut ?? '').slice(0, 10),
  fin: jour(p.fin),
  termine_le: jour(p.termine_le),
  budget_id: texte(p.budget_id),
  devis: texte(p.devis),
  devis_date: jour(p.devis_date),
  devis_accepte_le: jour(p.devis_accepte_le),
  facture: texte(p.facture),
  fait: Number(p.fait) || 0,
  total: Number(p.total) || 0,
  brief: p.brief && typeof p.brief === 'object' ? versBriefMission(p.brief) : null,
  brief_publie_le: jour(p.brief_publie_le),
  societe: String(p.societe ?? ''),
  objectifs: versObjectifs(p.objectifs),
  // La page Publications : visible du client une fois publiée (maquette du 27/12/2026). Sans la migration qui lui donne ses
  // publications, elle reste de mon côté.
  pages: (Array.isArray(p.pages) ? (p.pages as Brut[]) : [])
    .filter((g) => g.genre !== 'publications' || Array.isArray(g.publications))
    .map((g) => ({
    id: String(g.id),
    genre: (['marketing', 'ads', 'creatives', 'design', 'publications'] as const).find((x) => x === g.genre) ?? 'libre',
    titre: String(g.titre ?? ''),
    ordre: Number(g.ordre) || 0,
    publiee_le: String(g.publiee_le ?? '').slice(0, 10),
    brief: versBriefPage(g.brief),
    echeance: jour(g.echeance),
    blocs: versBlocs(g.blocs),
    // Les pubs liées restent chez moi, comme la première date d'une vidéo reportée et le projet d'où elle vient : le client
    // ne voit que son état et sa date (maquette validée le 20/12/2026).
    videos: versVideos(g.videos).map((v) => ({ ...v, pubs: [], prevue_depart: null, vient_de: null })),
    // Le dépôt du designer et sa validation restent entre nous : le client voit « À faire » jusqu'à « Livré », sans les
    // pubs liées, les fichiers déposés ni la remarque de retouche.
    visuels: versVisuels(g.visuels).map((v) => ({
      ...v,
      statut: v.statut === 'avalider' || v.statut === 'retouche' ? 'afaire' : v.statut,
      date_depart: null,
      vient_de: null,
      pubs: [],
      fichiers: [],
      retouche: '',
      depose_le: null,
    })),
    publications: versPublicationsClient(g.publications),
    annulee: g.suivi === 'annulee',
  })),
  taches: (Array.isArray(p.taches) ? (p.taches as Brut[]) : []).map((t) => ({
    id: String(t.id),
    titre: String(t.titre ?? ''),
    date: String(t.date ?? '').slice(0, 10),
    etat: (['encours', 'attente', 'fait'] as const).find((e) => e === t.etat) ?? 'afaire',
    cle: Boolean(t.cle),
    responsable: t.responsable === 'client' ? 'client' : 'moi',
    fait_le: texte(t.fait_le),
    reponse: String(t.reponse ?? ''),
    reponse_fichiers: versFichiers(t.reponse_fichiers),
  })),
})

// Ses projets, les plus récents d'abord. Sans la fonction en base (migration pas encore passée) : aucun projet.
export const lireMesProjets = cache(async (): Promise<ProjetClient[]> => {
  const supabase = await createClient()
  const vu = clientVu()
  const { data, error } = vu ? await supabase.rpc('espace_vue', { p_client: vu, p_quoi: 'projets' }) : await supabase.rpc('espace_projets')
  if (error) {
    if (/espace_projets|does not exist|Could not find the function|schema cache/i.test(error.message)) return []
    throw new Error(`Lecture des projets : ${error.message}`)
  }
  const brut = (data as { projets?: unknown } | null)?.projets
  return Array.isArray(brut) ? (brut as Brut[]).map(versProjet) : []
})

export async function lireMonProjet(id: string): Promise<ProjetClient | null> {
  return (await lireMesProjets()).find((p) => p.id === id) ?? null
}
