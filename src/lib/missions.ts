// Le suivi du travail client (maquettes validées le 18/12/2026). À l'écran : des « Projets ». En base : des « missions »,
// car « projets » est la table de mes projets à moi (menu Finances).
// Client → Projet (son brief, lié à un devis ou à une facture, et à un budget Ads) → ses pages (Stratégie marketing,
// Stratégie Ads, Stratégie créatives, Design, ou une page libre), chacune avec son brief, ses détails, ses tâches et ses
// notes internes. L'avancement se compte sur les tâches. Rien ne se voit côté client avant d'être publié.
// Ce fichier n'importe rien du serveur : il sert aussi aux fenêtres, dans le navigateur.
import type { NomIcone } from '@/components/ui'

export type StatutMission = 'en_cours' | 'termine'
export type GenrePage = 'marketing' | 'ads' | 'creatives' | 'design' | 'publications' | 'libre'
export type EtatTache = 'afaire' | 'encours' | 'attente' | 'fait'
export type Responsable = 'moi' | 'client'

// Brief guidé du projet, et celui d'une page.
export type BriefMission = { objectif: string; positionnement: string; cible: string; message: string; livrables: string }
export type BriefPage = { objectif: string; livrables: string }

// Un objectif chiffré : un nombre de résultats à atteindre, ou un coût par résultat à ne pas dépasser (en DA).
export type ObjectifMission = { id: string; label: string; cible: number; mesure: 'resultats' | 'cout'; resultats: string }

// Les détails d'une page : du texte (titre et lignes), une image, un fichier ou un lien.
export type GenreBloc = 'texte' | 'image' | 'fichier' | 'lien'
export type Bloc = { id: string; genre: GenreBloc; titre: string; texte: string; url: string }

// Stratégie créatives : le script de chaque vidéo, plan par plan, et les pubs qui la diffusent.
export type StatutVideo = 'script' | 'prete' | 'publiee'
export type PlanVideo = { temps: string; image: string; voix: string }
// Son suivi (maquette validée le 20/12/2026) : sa date prévue (la première est gardée au premier report), sa vraie date de
// publication ; réattribuée à un autre projet du client ou annulée, elle reste dans son projet d'origine, marquée.
// Les raisons et les commentaires sont dans le journal (mission_journal), jamais ici : le client lit ces vidéos.
export type SuiviElement = 'reattribuee' | 'annulee'
export type LienProjet = { mission_id: string; page_id: string; nom: string; le: string | null }
export type Video = {
  id: string
  titre: string
  format: string
  duree: number | null
  objectif: string
  statut: StatutVideo
  plans: PlanVideo[]
  cta: string
  musique: string
  pubs: string[]
  prevue: string | null
  prevue_depart: string | null
  publiee_le: string | null
  suivi: SuiviElement | null
  suivi_le: string | null
  // Réattribuée : le projet qui la reçoit. Arrivée d'un autre projet : celui d'où elle vient.
  vers: LienProjet | null
  vient_de: LienProjet | null
  // La vidéo finale (maquette validée le 31/12/2026) : déposée dans sa fenêtre (ou par le monteur, avec son lien), rangée
  // dans le Drive du projet (Clients Rubis / client / projet / Vidéos). C'est elle que Rubis publie.
  fichier: FichierVideo | null
}

// Le journal d'une vidéo, d'un visuel ou d'une page : daté, avec la raison écrite. Jamais côté client.
export type QuoiJournal = 'ajout' | 'statut' | 'date' | 'report' | 'reattribution' | 'arrivee' | 'annulation' | 'commentaire'
export type EntreeJournal = { id: string; mission_id: string; page_id: string | null; element: string | null; quoi: QuoiJournal; avant: string; apres: string; texte: string; le: string }

// Design : les visuels à faire. Leur suivi (maquette validée le 20/12/2026), comme celui d'une vidéo : la première date gardée
// au premier report, réattribué à un autre projet ou annulé (il reste dans son projet d'origine, marqué).
// Ses pubs liées et ses fichiers (maquette validée le 22/12/2026) : le designer dépose ses fichiers par son lien, rangés dans
// le Drive (Clients Rubis / client / projet / Design) ; le visuel passe « À valider », puis « Livré » ou « Retouche demandée ».
export type StatutVisuel = 'afaire' | 'attente' | 'avalider' | 'retouche' | 'livre'
// Un fichier déposé : son dossier Drive (Design du projet) et ses dimensions, lues par le navigateur au dépôt.
export type FichierDrive = { id: string; nom: string; type: string; le: string; dossier: string; largeur: number | null; hauteur: number | null }
// La vidéo finale : son poids (octets) et sa durée (secondes), lus par le navigateur au dépôt.
export type FichierVideo = FichierDrive & { taille: number | null; duree: number | null }
export type Visuel = {
  id: string
  date: string | null
  format: string
  texte: string
  statut: StatutVisuel
  date_depart: string | null
  suivi: SuiviElement | null
  suivi_le: string | null
  vers: LienProjet | null
  vient_de: LienProjet | null
  pubs: string[]
  fichiers: FichierDrive[]
  retouche: string
  depose_le: string | null
}

export type Mission = {
  id: string
  client_id: string
  nom: string
  statut: StatutMission
  debut: string
  fin: string | null
  devis_id: string | null
  facture_id: string | null
  budget_id: string | null
  brief: BriefMission
  brief_publie_le: string | null
  objectifs: ObjectifMission[]
  termine_le: string | null
  created_at: string
}

export type PageMission = {
  id: string
  mission_id: string
  genre: GenrePage
  titre: string
  ordre: number
  brief: BriefPage
  echeance: string | null
  blocs: Bloc[]
  videos: Video[]
  visuels: Visuel[]
  notes: string
  publiee_le: string | null
  partage: string | null
  // Son suivi (maquette validée le 20/12/2026), comme celui d'une vidéo : la première échéance gardée au premier report ;
  // annulée ; ou réattribuée : la page est partie dans un autre projet (vers) et ceci n'est que la trace laissée à sa place.
  echeance_depart: string | null
  suivi: SuiviElement | null
  suivi_le: string | null
  vers: LienProjet | null
  vient_de: LienProjet | null
  // Publications : celles de la page (les pubs liées s'y ajoutent à l'affichage).
  publications: Publication[]
}

// Publications (maquette validée le 22/12/2026), comme Meta Business Suite : on produit dans Stratégie créatives et Design,
// on publie ici. Une publication : son contenu (une vidéo ou un visuel du projet), organique ou pub, où, le format, quand,
// la légende, les hashtags, le lien ou le bouton, le statut et le lien du post (collé par le community manager).
// Son envoi (maquette validée le 31/12/2026) : « auto », Rubis la publie à sa date et à son heure sur la page Facebook et
// le compte Instagram du client ; « main », le community manager la publie, comme avant. « page_meta » : la page choisie
// quand le client en a plusieurs.
export type Plateforme = 'instagram' | 'facebook' | 'tiktok'
export type StatutPublication = 'prete' | 'programmee' | 'publiee'
export type EnvoiPublication = 'auto' | 'main'
export type ContenuPublication = { genre: 'video' | 'visuel'; page: string; id: string }
export type Publication = {
  id: string
  contenu: ContenuPublication | null
  diffusion: 'organique' | 'pub'
  plateformes: Plateforme[]
  format: string
  date: string | null
  heure: string
  legende: string
  hashtags: string
  lien: string
  statut: StatutPublication
  lien_post: string
  publiee_le: string | null
  envoi: EnvoiPublication
  page_meta: string
}

export type FichierReponse = { nom: string; url: string }
export type Tache = {
  id: string
  mission_id: string
  page_id: string | null
  titre: string
  date: string
  responsable: Responsable
  etat: EtatTache
  cle: boolean
  fait_le: string | null
  reponse: string
  reponse_fichiers: FichierReponse[]
  faite_par_client: boolean
}

// ---------- Libellés ----------

// Les pages proposées à la création d'un projet : la même architecture pour chaque projet.
export const PAGES_TYPES: { genre: Exclude<GenrePage, 'libre'>; titre: string }[] = [
  { genre: 'marketing', titre: 'Stratégie marketing' },
  { genre: 'ads', titre: 'Stratégie Ads' },
  { genre: 'creatives', titre: 'Stratégie créatives' },
  { genre: 'design', titre: 'Design' },
  { genre: 'publications', titre: 'Publications' },
]
export const ICONE_PAGE: Record<GenrePage | 'brief' | 'planning', NomIcone> = {
  brief: 'devis',
  marketing: 'tableau',
  ads: 'megaphone',
  creatives: 'bulle',
  design: 'image',
  publications: 'calendrier',
  libre: 'dossier',
  planning: 'planning',
}

export const BRIEF_CHAMPS: [keyof BriefMission, string][] = [
  ['objectif', 'Objectif'],
  ['positionnement', 'Positionnement'],
  ['cible', 'Cible'],
  ['message', 'Message clé'],
  ['livrables', 'Ce qu’on livre'],
]
export const BRIEF_PAGE_CHAMPS: [keyof BriefPage, string][] = [
  ['objectif', 'Objectif'],
  ['livrables', 'Ce qu’on livre'],
]

export const ETATS_TACHE: [EtatTache, string][] = [
  ['afaire', 'À faire'],
  ['encours', 'En cours'],
  ['attente', 'En attente du client'],
  ['fait', 'Fait'],
]
export const STATUTS_VIDEO: [StatutVideo, string][] = [
  ['script', 'Script en cours'],
  ['prete', 'Prête'],
  ['publiee', 'Publiée'],
]
export const STATUTS_VISUEL: [StatutVisuel, string][] = [
  ['afaire', 'À faire'],
  ['attente', 'En attente du client'],
  ['avalider', 'À valider'],
  ['retouche', 'Retouche demandée'],
  ['livre', 'Livré'],
]
export const estStatutVisuel = (s: unknown): s is StatutVisuel => STATUTS_VISUEL.some(([k]) => k === s)
export const FORMATS_VIDEO = ['Reel 9:16', 'Story 9:16', 'Carré 1:1', 'Paysage 16:9']
export const FORMATS_VISUEL = ['Carré', 'Story', 'Portrait', 'Paysage']
export const OBJECTIFS_VIDEO = ['Notoriété', 'Considération', 'Action']
export const PLATEFORMES: [Plateforme, string, string][] = [
  ['instagram', 'Instagram', 'IG'],
  ['facebook', 'Facebook', 'FB'],
  ['tiktok', 'TikTok', 'TT'],
]
export const FORMATS_PUBLICATION = ['Reel', 'Post', 'Story', 'Carrousel', 'Vidéo']
export const STATUTS_PUBLICATION: [StatutPublication, string][] = [
  ['prete', 'Prête'],
  ['programmee', 'Programmée'],
  ['publiee', 'Publiée'],
]
export const libelleStatutPublication = (s: StatutPublication) => STATUTS_PUBLICATION.find(([k]) => k === s)?.[1] ?? s
export const nomPlateforme = (p: Plateforme) => PLATEFORMES.find(([k]) => k === p)?.[1] ?? p

export const libelleEtat = (e: EtatTache) => ETATS_TACHE.find(([k]) => k === e)?.[1] ?? e
export const libelleStatutVideo = (s: StatutVideo) => STATUTS_VIDEO.find(([k]) => k === s)?.[1] ?? s
export const libelleStatutVisuel = (s: StatutVisuel) => STATUTS_VISUEL.find(([k]) => k === s)?.[1] ?? s
export const nomStatut = (s: StatutMission) => (s === 'termine' ? 'Terminé' : 'En cours')

// ---------- Lecture des lignes de la base ----------

const chaine = (v: unknown, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '')
const objet = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const liste = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const ident = (v: unknown) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : Math.random().toString(36).slice(2, 10))
const jourOuRien = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null)
const uuid = (v: unknown) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : null)
const lienProjet = (v: unknown): LienProjet | null => {
  const o = objet(v)
  const mission = uuid(o.mission_id)
  const page = uuid(o.page_id)
  return mission && page ? { mission_id: mission, page_id: page, nom: chaine(o.nom, 120), le: jourOuRien(o.le) } : null
}

export const versBriefMission = (v: unknown): BriefMission => {
  const o = objet(v)
  return { objectif: chaine(o.objectif), positionnement: chaine(o.positionnement), cible: chaine(o.cible), message: chaine(o.message), livrables: chaine(o.livrables) }
}
export const versBriefPage = (v: unknown): BriefPage => {
  const o = objet(v)
  return { objectif: chaine(o.objectif), livrables: chaine(o.livrables) }
}
export const versObjectifs = (v: unknown): ObjectifMission[] =>
  liste(v)
    .map((x) => {
      const o = objet(x)
      const cible = Number(o.cible)
      return { id: ident(o.id), label: chaine(o.label, 80), cible: Number.isFinite(cible) && cible > 0 ? cible : 0, mesure: o.mesure === 'cout' ? ('cout' as const) : ('resultats' as const), resultats: chaine(o.resultats, 60) }
    })
    .filter((o) => o.label && o.cible > 0)
export const versBlocs = (v: unknown): Bloc[] =>
  liste(v).map((x) => {
    const o = objet(x)
    const genre: GenreBloc = o.genre === 'image' || o.genre === 'fichier' || o.genre === 'lien' ? o.genre : 'texte'
    return { id: ident(o.id), genre, titre: chaine(o.titre, 120), texte: chaine(o.texte), url: chaine(o.url, 500) }
  })
export const versVideos = (v: unknown): Video[] =>
  liste(v).map((x) => {
    const o = objet(x)
    const duree = Number(o.duree)
    const statut: StatutVideo = o.statut === 'prete' || o.statut === 'publiee' ? o.statut : 'script'
    return {
      id: ident(o.id),
      titre: chaine(o.titre, 120),
      format: chaine(o.format, 30),
      duree: Number.isFinite(duree) && duree > 0 ? Math.round(duree) : null,
      objectif: chaine(o.objectif, 30),
      statut,
      plans: liste(o.plans).map((p) => {
        const q = objet(p)
        return { temps: chaine(q.temps, 20), image: chaine(q.image, 400), voix: chaine(q.voix, 400) }
      }),
      cta: chaine(o.cta, 200),
      musique: chaine(o.musique, 200),
      pubs: liste(o.pubs).filter((p): p is string => typeof p === 'string' && /^[\w-]{1,40}$/.test(p)),
      prevue: jourOuRien(o.prevue),
      prevue_depart: jourOuRien(o.prevue_depart),
      publiee_le: jourOuRien(o.publiee_le),
      suivi: o.suivi === 'reattribuee' || o.suivi === 'annulee' ? o.suivi : null,
      suivi_le: jourOuRien(o.suivi_le),
      vers: lienProjet(o.vers),
      vient_de: lienProjet(o.vient_de),
      fichier: versFichierVideo(o.fichier),
    }
  })
export const versVisuels = (v: unknown): Visuel[] =>
  liste(v).map((x) => {
    const o = objet(x)
    const statut: StatutVisuel = estStatutVisuel(o.statut) ? o.statut : 'afaire'
    return {
      id: ident(o.id),
      date: jourOuRien(o.date),
      format: chaine(o.format, 30),
      texte: chaine(o.texte, 300),
      statut,
      date_depart: jourOuRien(o.date_depart),
      suivi: o.suivi === 'reattribuee' || o.suivi === 'annulee' ? o.suivi : null,
      suivi_le: jourOuRien(o.suivi_le),
      vers: lienProjet(o.vers),
      vient_de: lienProjet(o.vient_de),
      pubs: liste(o.pubs).filter((p): p is string => typeof p === 'string' && /^[\w-]{1,40}$/.test(p)),
      fichiers: versFichiersDrive(o.fichiers),
      retouche: chaine(o.retouche, 1000),
      depose_le: jourOuRien(o.depose_le),
    }
  })
const dimension = (n: unknown) => (typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 20000 ? n : null)
export const versFichiersDrive = (v: unknown): FichierDrive[] =>
  liste(v)
    .map((x) => {
      const o = objet(x)
      const dossier = chaine(o.dossier, 120)
      return {
        id: chaine(o.id, 120),
        nom: chaine(o.nom, 200),
        type: chaine(o.type, 100),
        le: chaine(o.le, 30),
        dossier: /^[\w-]{10,120}$/.test(dossier) ? dossier : '',
        largeur: dimension(o.largeur),
        hauteur: dimension(o.hauteur),
      }
    })
    .filter((f) => /^[\w-]{10,120}$/.test(f.id))
    .slice(0, 20)

const mesure = (n: unknown, max: number) => (typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= max ? n : null)
export const versFichierVideo = (v: unknown): FichierVideo | null => {
  const [f] = versFichiersDrive([v])
  if (!f) return null
  const o = objet(v)
  const duree = mesure(o.duree, 36000)
  return { ...f, taille: mesure(o.taille, 1e11), duree: duree === null ? null : Math.round(duree * 10) / 10 }
}

// Le format d'un fichier déposé, d'après ses dimensions : portrait 4:5, story 9:16, carré 1:1, paysage 16:9.
export function formatDuFichier(f: Pick<FichierDrive, 'largeur' | 'hauteur'>): '' | 'portrait' | 'story' | 'carré' | 'paysage' {
  if (!f.largeur || !f.hauteur) return ''
  const r = f.largeur / f.hauteur
  if (r < 0.68) return 'story'
  if (r < 0.97) return 'portrait'
  if (r <= 1.03) return 'carré'
  return 'paysage'
}
// La forme prévue d'une vidéo, d'après son format (« Reel 9:16 », « Story 9:16 », « Carré 1:1 », « Paysage 16:9 »).
export const formeDuFormat = (format: string): '' | 'story' | 'carré' | 'paysage' => (format.includes('9:16') ? 'story' : format.includes('1:1') ? 'carré' : format.includes('16:9') ? 'paysage' : '')
// Le format de publication d'une vidéo, d'après le sien : un Reel, une Story, sinon une Vidéo.
export const formatPublicationVideo = (format: string) => (format.startsWith('Reel') ? 'Reel' : format.startsWith('Story') ? 'Story' : 'Vidéo')
// Un plan de script qui dit quelque chose : une image ou une voix (un temps seul ne dit rien).
export const planEcrit = (p: PlanVideo) => Boolean(p.image.trim() || p.voix.trim())
export const versFichiers = (v: unknown): FichierReponse[] =>
  liste(v)
    .map((x) => {
      const o = objet(x)
      return { nom: chaine(o.nom, 200), url: chaine(o.url, 500) }
    })
    .filter((f) => f.url.startsWith('https://'))

type Ligne = Record<string, unknown>
export const versMission = (l: Ligne): Mission => ({
  id: String(l.id),
  client_id: String(l.client_id),
  nom: chaine(l.nom, 120),
  statut: l.statut === 'termine' ? 'termine' : 'en_cours',
  debut: String(l.debut).slice(0, 10),
  fin: jourOuRien(l.fin),
  devis_id: (l.devis_id as string | null) ?? null,
  facture_id: (l.facture_id as string | null) ?? null,
  budget_id: (l.budget_id as string | null) ?? null,
  brief: versBriefMission(l.brief),
  brief_publie_le: jourOuRien(l.brief_publie_le),
  objectifs: versObjectifs(l.objectifs),
  termine_le: jourOuRien(l.termine_le),
  created_at: String(l.created_at ?? ''),
})
export const versPublications = (v: unknown): Publication[] =>
  liste(v).map((x) => {
    const o = objet(x)
    const c = objet(o.contenu)
    const contenu: ContenuPublication | null =
      (c.genre === 'video' || c.genre === 'visuel') && uuid(c.page) && typeof c.id === 'string' && /^[\w-]{1,40}$/.test(c.id) ? { genre: c.genre, page: c.page as string, id: c.id } : null
    const plateformes = PLATEFORMES.map(([k]) => k).filter((k) => liste(o.plateformes).includes(k))
    return {
      id: ident(o.id),
      contenu,
      diffusion: o.diffusion === 'pub' ? 'pub' : 'organique',
      plateformes,
      format: chaine(o.format, 30),
      date: jourOuRien(o.date),
      heure: typeof o.heure === 'string' && /^\d{2}:\d{2}$/.test(o.heure) ? o.heure : '',
      legende: chaine(o.legende, 5000),
      hashtags: chaine(o.hashtags, 500),
      lien: chaine(o.lien, 300),
      statut: o.statut === 'programmee' || o.statut === 'publiee' ? o.statut : 'prete',
      lien_post: chaine(o.lien_post, 500),
      publiee_le: jourOuRien(o.publiee_le),
      // Une publication d'avant l'envoi automatique : à la main, comme elle l'a toujours été.
      envoi: o.envoi === 'auto' ? 'auto' : 'main',
      page_meta: typeof o.page_meta === 'string' && /^\d{5,32}$/.test(o.page_meta) ? o.page_meta : '',
    }
  })

export const versPage = (l: Ligne): PageMission => ({
  id: String(l.id),
  mission_id: String(l.mission_id),
  genre: (['marketing', 'ads', 'creatives', 'design', 'publications'] as const).find((g) => g === l.genre) ?? 'libre',
  titre: chaine(l.titre, 80),
  ordre: Number(l.ordre) || 0,
  brief: versBriefPage(l.brief),
  echeance: jourOuRien(l.echeance),
  blocs: versBlocs(l.blocs),
  videos: versVideos(l.videos),
  visuels: versVisuels(l.visuels),
  notes: chaine(l.notes),
  publiee_le: jourOuRien(l.publiee_le),
  partage: typeof l.partage === 'string' ? l.partage : null,
  echeance_depart: jourOuRien(l.echeance_depart),
  suivi: l.suivi === 'reattribuee' || l.suivi === 'annulee' ? l.suivi : null,
  suivi_le: jourOuRien(l.suivi_le),
  vers: lienProjet(l.vers),
  vient_de: lienProjet(l.vient_de),
  publications: versPublications(l.publications),
})
const QUOI_JOURNAL: QuoiJournal[] = ['ajout', 'statut', 'date', 'report', 'reattribution', 'arrivee', 'annulation', 'commentaire']
export const versEntreeJournal = (l: Ligne): EntreeJournal => ({
  id: String(l.id),
  mission_id: String(l.mission_id),
  page_id: (l.page_id as string | null) ?? null,
  element: typeof l.element === 'string' ? l.element : null,
  quoi: QUOI_JOURNAL.find((q) => q === l.quoi) ?? 'commentaire',
  avant: chaine(l.avant, 200),
  apres: chaine(l.apres, 200),
  texte: chaine(l.texte, 2000),
  le: String(l.le ?? ''),
})
export const versTache = (l: Ligne): Tache => ({
  id: String(l.id),
  mission_id: String(l.mission_id),
  page_id: (l.page_id as string | null) ?? null,
  titre: chaine(l.titre, 120),
  date: String(l.date).slice(0, 10),
  responsable: l.responsable === 'client' ? 'client' : 'moi',
  etat: (['encours', 'attente', 'fait'] as const).find((e) => e === l.etat) ?? 'afaire',
  cle: Boolean(l.cle),
  fait_le: typeof l.fait_le === 'string' ? l.fait_le : null,
  reponse: chaine(l.reponse, 2000),
  reponse_fichiers: versFichiers(l.reponse_fichiers),
  faite_par_client: Boolean(l.faite_par_client),
})

// ---------- Avancement, retards, attentes ----------

export type Avancement = { fait: number; total: number; pct: number }
export const avancement = (taches: Pick<Tache, 'etat'>[]): Avancement => {
  const fait = taches.filter((t) => t.etat === 'fait').length
  const total = taches.length
  return { fait, total, pct: total ? Math.round((100 * fait) / total) : 0 }
}

// L'avancement d'un projet (validé le 31/12/2026) compte tout : ses tâches faites, ses vidéos publiées et ses visuels livrés.
// Une vidéo ou un visuel annulé, ou parti dans un autre projet, ne compte plus ; une page annulée ou partie non plus.
export function avancementProjet(taches: Pick<Tache, 'etat'>[], pages: Pick<PageMission, 'suivi' | 'videos' | 'visuels'>[]): Avancement {
  const gardees = pages.filter((p) => !p.suivi)
  const videos = gardees.flatMap((p) => p.videos.filter((v) => !v.suivi))
  const visuels = gardees.flatMap((p) => p.visuels.filter((v) => !v.suivi))
  const fait = taches.filter((t) => t.etat === 'fait').length + videos.filter((v) => v.statut === 'publiee').length + visuels.filter((v) => v.statut === 'livre').length
  const total = taches.length + videos.length + visuels.length
  return { fait, total, pct: total ? Math.round((100 * fait) / total) : 0 }
}

// Une tâche bloque : elle attend le client, ou sa date est passée sans qu'elle soit faite.
export const enAttente = (t: Pick<Tache, 'etat'>) => t.etat === 'attente'
export const enRetard = (t: Pick<Tache, 'etat' | 'date'>, jour: string) => t.etat !== 'fait' && t.etat !== 'attente' && t.date < jour
export const bloque = (t: Pick<Tache, 'etat' | 'date'>, jour: string) => enAttente(t) || enRetard(t, jour)

// L'étiquette d'une tâche : son état, ou « En retard » quand sa date est passée.
export type GenreEtiquette = 'ok' | 'attention' | 'alerte' | 'neutre' | 'discret'
export function etiquette(t: Pick<Tache, 'etat' | 'date'>, jour: string): { genre: GenreEtiquette; icone: NomIcone; label: string } {
  if (t.etat === 'fait') return { genre: 'ok', icone: 'coche', label: 'Fait' }
  if (t.etat === 'attente') return { genre: 'attention', icone: 'horloge', label: 'En attente du client' }
  if (t.date < jour) return { genre: 'alerte', icone: 'alerte', label: 'En retard' }
  if (t.etat === 'encours') return { genre: 'neutre', icone: 'demi', label: 'En cours' }
  return { genre: 'discret', icone: 'horloge', label: 'À faire' }
}

// La prochaine étape clé pas encore faite, la plus proche.
export const prochaineEtape = (taches: Tache[]) =>
  taches
    .filter((t) => t.cle && t.etat !== 'fait')
    .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null

export const parDate = (a: Pick<Tache, 'date' | 'titre'>, b: Pick<Tache, 'date' | 'titre'>) => a.date.localeCompare(b.date) || a.titre.localeCompare(b.titre)

const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
const JOURS_COURTS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.']
export const nomMois = (iso: string) => `${MOIS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
export const jourCourt = (iso: string) => JOURS_COURTS[new Date(`${iso.slice(0, 10)}T00:00:00Z`).getUTCDay()]
export const jourMois = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

// Des tâches rangées par mois, dans l'ordre des dates.
export function parMois<T extends Pick<Tache, 'date' | 'titre'>>(taches: T[]): { mois: string; taches: T[] }[] {
  const groupes: { mois: string; taches: T[] }[] = []
  for (const t of [...taches].sort(parDate)) {
    const mois = nomMois(t.date)
    const dernier = groupes[groupes.length - 1]
    if (dernier?.mois === mois) dernier.taches.push(t)
    else groupes.push({ mois, taches: [t] })
  }
  return groupes
}

// ---------- Suivi des vidéos (maquette validée le 20/12/2026) ----------

// Reportée : sa date prévue a changé depuis la première, et elle n'est pas encore publiée. Sans date, elle est reportée en
// « date ouverte » (décidé le 20/12/2026) : la première date reste, la nouvelle n'est pas encore fixée.
export const videoReportee = (v: Pick<Video, 'statut' | 'suivi' | 'prevue' | 'prevue_depart'>) =>
  !v.suivi && v.statut !== 'publiee' && Boolean(v.prevue_depart && v.prevue !== v.prevue_depart)
// Un visuel reporté : sa date a changé depuis la première (ou elle est ouverte), et il n'est pas encore livré.
export const visuelReporte = (v: Pick<Visuel, 'statut' | 'suivi' | 'date' | 'date_depart'>) => !v.suivi && v.statut !== 'livre' && Boolean(v.date_depart && v.date !== v.date_depart)
// Une page reportée : son échéance a changé depuis la première (ou elle est ouverte).
export const pageReportee = (p: Pick<PageMission, 'suivi' | 'echeance' | 'echeance_depart'>) => !p.suivi && Boolean(p.echeance_depart && p.echeance !== p.echeance_depart)
// Publiée après un report.
export const publieeApresReport = (v: Pick<Video, 'statut' | 'suivi' | 'prevue' | 'prevue_depart'>) =>
  !v.suivi && v.statut === 'publiee' && Boolean(v.prevue_depart && v.prevue !== v.prevue_depart)

// « 7 vidéos : 4 publiées, 1 reportée, 1 réattribuée, 1 annulée » ; une seule : « 1 vidéo ».
export function resumeVideos(videos: Video[]): string {
  const n = videos.length
  if (n <= 1) return `${n} vidéo`
  const c = { publiee: 0, prete: 0, script: 0, reportee: 0, reattribuee: 0, annulee: 0 }
  for (const v of videos) {
    if (v.suivi) c[v.suivi]++
    else if (videoReportee(v)) c.reportee++
    else c[v.statut]++
  }
  const mots: [keyof typeof c, string, string][] = [
    ['publiee', 'publiée', 'publiées'],
    ['prete', 'prête', 'prêtes'],
    ['script', 'en cours', 'en cours'],
    ['reportee', 'reportée', 'reportées'],
    ['reattribuee', 'réattribuée', 'réattribuées'],
    ['annulee', 'annulée', 'annulées'],
  ]
  return `${n} vidéos : ${mots
    .filter(([k]) => c[k])
    .map(([k, un, plusieurs]) => `${c[k]} ${c[k] > 1 ? plusieurs : un}`)
    .join(', ')}`
}

// « 2 visuels : 1 à valider, 1 à faire » (maquette validée le 22/12/2026), comme pour les vidéos.
export function resumeVisuels(visuels: Visuel[]): string {
  const n = visuels.length
  if (n <= 1) return `${n} visuel`
  const c = { avalider: 0, retouche: 0, afaire: 0, attente: 0, reporte: 0, livre: 0, reattribuee: 0, annulee: 0 }
  for (const v of visuels) {
    if (v.suivi) c[v.suivi]++
    else if (visuelReporte(v)) c.reporte++
    else c[v.statut]++
  }
  const mots: [keyof typeof c, string, string][] = [
    ['avalider', 'à valider', 'à valider'],
    ['retouche', 'retouche demandée', 'retouches demandées'],
    ['afaire', 'à faire', 'à faire'],
    ['attente', 'en attente du client', 'en attente du client'],
    ['reporte', 'reporté', 'reportés'],
    ['livre', 'livré', 'livrés'],
    ['reattribuee', 'réattribué', 'réattribués'],
    ['annulee', 'annulé', 'annulés'],
  ]
  return `${n} visuels : ${mots
    .filter(([k]) => c[k])
    .map(([k, un, plusieurs]) => `${c[k]} ${c[k] > 1 ? plusieurs : un}`)
    .join(', ')}`
}

// ---------- Texte d'un bloc ----------

// Le texte d'un bloc s'écrit comme on parle : « - » ou « • » au début d'une ligne fait une puce ; « 1. » commence une étape
// numérotée, et les lignes qui suivent la décrivent jusqu'à une ligne vide ; le reste fait des paragraphes.
export type Morceau = { genre: 'paragraphe'; texte: string } | { genre: 'puces'; lignes: string[] } | { genre: 'etapes'; etapes: { titre: string; texte: string }[] }
export function decouper(texte: string): Morceau[] {
  const morceaux: Morceau[] = []
  let etapeOuverte = false
  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.trim()
    const dernier = morceaux[morceaux.length - 1]
    if (!ligne) {
      etapeOuverte = false
      continue
    }
    const puce = ligne.match(/^[-•*]\s+(.*)$/)
    const etape = ligne.match(/^\d{1,2}[.)]\s+(.*)$/)
    if (puce) {
      etapeOuverte = false
      if (dernier?.genre === 'puces') dernier.lignes.push(puce[1])
      else morceaux.push({ genre: 'puces', lignes: [puce[1]] })
    } else if (etape) {
      etapeOuverte = true
      if (dernier?.genre === 'etapes') dernier.etapes.push({ titre: etape[1], texte: '' })
      else morceaux.push({ genre: 'etapes', etapes: [{ titre: etape[1], texte: '' }] })
    } else if (etapeOuverte && dernier?.genre === 'etapes') {
      const e = dernier.etapes[dernier.etapes.length - 1]
      e.texte = e.texte ? `${e.texte} ${ligne}` : ligne
    } else if (dernier?.genre === 'paragraphe') {
      dernier.texte = `${dernier.texte} ${ligne}`
    } else {
      morceaux.push({ genre: 'paragraphe', texte: ligne })
    }
  }
  return morceaux
}

// Un lien de bloc ou de fichier : seulement https://.
export const lienSur = (url: string) => (/^https:\/\/[^\s<>"']+$/i.test(url) ? url : null)

// Un identifiant court pour un bloc, une vidéo ou un visuel.
export const nouvelId = () => Math.random().toString(36).slice(2, 10)

// Le planning d'un groupe (31/12/2026) : une fenêtre ouverte de là y revient, avec sa vue et ses filtres. L'adresse entière
// voyage dans « depuis » ; seule cette forme est acceptée, rien d'autre ne peut s'y glisser.
const RETOUR_GROUPE = /^\/clients\/groupe\/[0-9a-f-]{36}\?onglet=planning(&(vue|societe|projet|type|etat|mois|annee)=[\w-]{1,40})*$/
export const estRetourGroupe = (v: string) => RETOUR_GROUPE.test(v)

// D'où s'ouvre une fenêtre, et où elle revient : le brief (rien), une page (son id), le planning du projet, l'onglet
// Projets de la fiche du client, ou le planning de tous les clients.
export function retourDepuis(clientId: string, missionId: string, depuis: string) {
  if (estRetourGroupe(depuis)) return depuis
  const base = `/clients/${clientId}/projets/${missionId}`
  if (depuis === 'fiche') return `/clients/${clientId}?onglet=projets`
  if (depuis === 'fiche-planning') return `/clients/${clientId}?onglet=projets&affichage=planning`
  if (depuis === 'general') return '/planning'
  if (depuis === 'planning') return `${base}?page=planning`
  if (/^[0-9a-f-]{36}$/i.test(depuis)) return `${base}?page=${depuis}`
  // Depuis la fenêtre d'une publication (31/12/2026), pour y déposer le fichier qui manque : on y revient, sur la
  // publication (« pub.<page>.<id> ») ou, pas encore enregistrée, sur son contenu (« pubn.<page>.<genre>.<page>.<id> »).
  const pub = depuis.match(/^pub\.([0-9a-f-]{36})\.([\w-]{1,40})$/i)
  if (pub) return `${base}/publication?page=${pub[1]}&id=${pub[2]}`
  const neuve = depuis.match(/^pubn\.([0-9a-f-]{36})\.(video|visuel)\.([0-9a-f-]{36})\.([\w-]{1,40})$/i)
  if (neuve) return `${base}/publication?page=${neuve[1]}&contenu=${neuve[2]}:${neuve[3]}:${neuve[4]}`
  return base
}

// Les initiales d'un client pour le planning : sans la forme de la société (« SARL BENZAMIA PROMOTION » → « BP »).
export function initialesDe(nom: string) {
  const mots = nom.split(/[\s'’-]+/).filter((m) => m && !/^(sarl|eurl|spa|snc|sas|ets|ste|société|societe|groupe|la|le|les|de|du|des|l|d)$/i.test(m))
  return (mots.slice(0, 2).map((m) => m[0]).join('') || nom.slice(0, 2)).toUpperCase()
}
