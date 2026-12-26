// Media buying : la largeur de chaque colonne, réglable comme dans Meta (maquette validée par Ahmad le 26/12/2026). On glisse
// le bord droit d'un titre ; la largeur reste en place à la prochaine visite, sur les trois onglets, et Meta et TikTok gardent
// chacun les leurs. Au départ, chaque colonne prend la largeur de ce qu'elle montre, et au moins celle de son titre.
// Ce fichier ne lit rien : il sert au serveur comme au navigateur.

export const LARGEUR_MIN = 60
export const LARGEUR_MAX = 900
export type Largeurs = Record<string, number>

// Les largeurs de départ (en pixels) des colonnes qui en ont besoin d'une à elles.
const DEPART: Record<string, number> = {
  decision: 210,
  creatif: 120,
  diffusion: 130,
  cout_resultat: 150,
  resultats: 140,
  budget: 170,
  depense: 160,
  impressions: 130,
  cpm: 110,
  couverture: 130,
  repetition: 120,
  cout_1000_personnes: 150,
  debut: 110,
  fin: 110,
  objectif_calcule: 140,
  ecart: 120,
  clics_lien: 140,
  ctr_lien: 120,
  cpc_lien: 140,
  clics: 120,
  ctr: 120,
  client: 180,
  bc: 180,
  objectif: 180,
  compte: 210,
}

// La largeur de départ d'une colonne : celle de ce qu'elle montre, élargie si son titre ne tient pas sur une ligne
// (13 px, à peu près 6,5 px par lettre, la flèche de tri en plus).
export function largeurDepart(cle: string, nom: string, o: { droite?: boolean; indicateur?: boolean; tri?: boolean } = {}) {
  const base = DEPART[cle] ?? (o.indicateur ? 150 : o.droite ? 130 : 170)
  const titre = Math.ceil(nom.length * 6.5) + 28 + (o.tri ? 24 : 0)
  return Math.min(LARGEUR_MAX, Math.max(base, titre))
}

// Une largeur reçue (du navigateur ou de la base) : un nombre de pixels entre le minimum et le maximum, sinon rien.
export const largeurPropre = (n: unknown): number | null => (typeof n === 'number' && Number.isFinite(n) ? Math.round(Math.min(LARGEUR_MAX, Math.max(LARGEUR_MIN, n))) : null)
// La clé d'une colonne : celle du catalogue (« resultats »), d'un indicateur (« i:<id> »), ou « nom », « decision », « creatif ».
export const clePropre = (cle: unknown): cle is string => typeof cle === 'string' && /^[a-z0-9_:-]{1,60}$/.test(cle)

export function lireLargeurs(v: unknown): Largeurs {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  const sortie: Largeurs = {}
  for (const [cle, n] of Object.entries(v as Record<string, unknown>).slice(0, 100)) {
    const l = largeurPropre(n)
    if (l !== null && clePropre(cle)) sortie[cle] = l
  }
  return sortie
}

// Les colonnes d'un tableau, dans l'ordre, avec leur largeur (la mienne, sinon celle de départ). Les deux premières (cocher,
// allumer) gardent la leur. La largeur du tableau est leur somme : il défile de côté plutôt que d'écraser les chiffres.
export type LargeurColonne = { cle: string; nom: string; largeur: number; reglable: boolean }
export const colonneFixe = (cle: string, nom: string, largeur: number): LargeurColonne => ({ cle, nom, largeur, reglable: false })
export const colonneReglable = (largeurs: Largeurs, cle: string, nom: string, depart: number): LargeurColonne => ({ cle, nom, largeur: largeurs[cle] ?? depart, reglable: true })
export const largeurTotale = (cols: LargeurColonne[]) => cols.reduce((t, c) => t + c.largeur, 0)
