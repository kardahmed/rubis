// L'ad set Meta, comme dans le Gestionnaire de publicités : l'audience (Advantage+, contrôles stricts, suggestions) et les placements.

export type AudienceMeta = {
  // Audience Advantage+ : Meta trouve l'audience, les suggestions ne sont que des pistes.
  advantage: boolean
  // Contrôles : Meta n'en sort jamais.
  lieux: string
  age_min: number
  langues: string[]
  exclues: string[]
  // Suggestions (strictes si Advantage+ est désactivée).
  age_de: number
  age_a: number
  genre: 'tous' | 'femmes' | 'hommes'
  interets: string[]
  audiences: string[]
}
export type PlacementsMeta = { mode: 'advantage' | 'manuels'; choisis: string[] }

export const AUDIENCE_VIDE: AudienceMeta = { advantage: true, lieux: '', age_min: 18, langues: [], exclues: [], age_de: 18, age_a: 65, genre: 'tous', interets: [], audiences: [] }
export const lireAudience = (a: unknown, lieux = ''): AudienceMeta => ({ ...AUDIENCE_VIDE, lieux, ...(a && typeof a === 'object' ? (a as Partial<AudienceMeta>) : {}) })
export const lirePlacements = (p: unknown): PlacementsMeta => ({ mode: 'advantage', choisis: [], ...(p && typeof p === 'object' ? (p as Partial<PlacementsMeta>) : {}) })

export const GENRES: [AudienceMeta['genre'], string][] = [
  ['tous', 'Tous les genres'],
  ['femmes', 'Femmes'],
  ['hommes', 'Hommes'],
]
export const LANGUES = ['Arabe', 'Français', 'Anglais', 'Espagnol', 'Italien', 'Allemand', 'Turc']
// Quelques pistes de ciblage avancé : on peut en taper d'autres.
export const INTERETS = ['Pâtisserie', 'Cuisine', 'Mode', 'Beauté', 'Parfums', 'Immobilier', 'Décoration', 'Voyages', 'Sport', 'Technologie', 'Jeux vidéo', 'Automobile', 'Entrepreneuriat', 'Parents', 'Mariage', 'Étudiants', 'Achats en ligne']

// Les placements, rangés comme dans Meta.
export const PLACEMENTS_META: [groupe: string, placements: string[]][] = [
  ['Plateformes', ['Facebook', 'Instagram', 'WhatsApp', 'Messenger', 'Threads', 'Audience Network']],
  ['Fils', ['Fil Facebook', 'Fil Instagram', 'Marketplace', 'Explorer Instagram', 'Fil Threads', 'Fil du profil Facebook', 'Fil du profil Instagram']],
  ['Stories, Statut et Reels', ['Stories Instagram', 'Stories Facebook', 'Reels Instagram', 'Reels Facebook', 'Statut WhatsApp']],
  ['Vidéos in-stream', ['Vidéos in-stream Facebook', 'Publicités dans les Reels Facebook']],
  ['Résultats de recherche', ['Recherche Facebook', 'Recherche Instagram']],
  ['Applications et sites', ['Audience Network : natif, bannière et interstitiel', 'Audience Network : vidéos avec récompense']],
]
// Les publicités vers une messagerie ne passent pas partout : Rubis ne propose que les placements compatibles.
const HORS_MESSAGERIE = ['Threads', 'Audience Network', 'Fil Threads', 'Recherche Facebook', 'Recherche Instagram', 'Vidéos in-stream Facebook', 'Publicités dans les Reels Facebook', 'Audience Network : natif, bannière et interstitiel', 'Audience Network : vidéos avec récompense']
const MESSAGERIES = ['WhatsApp', 'Messenger', 'Instagram Direct', 'Applications de messagerie']
export const placementsPour = (lieu: string): [string, string[]][] =>
  PLACEMENTS_META.map(([g, l]) => [g, MESSAGERIES.includes(lieu) ? l.filter((p) => !HORS_MESSAGERIE.includes(p)) : l] as [string, string[]]).filter(([, l]) => l.length)

// Le ciblage écrit en une ligne, pour les listes : « Femmes, 25 à 45 ans, Alger, Blida, Pâtisserie ».
export function resumeAudience(a: AudienceMeta) {
  const genre = a.genre === 'femmes' ? 'Femmes' : a.genre === 'hommes' ? 'Hommes' : ''
  const age = a.age_de > 18 || a.age_a < 65 ? `${a.age_de} à ${a.age_a === 65 ? '65+' : a.age_a} ans` : ''
  return [a.advantage ? 'Advantage+' : '', genre, age, a.lieux, ...a.interets, ...a.audiences].filter(Boolean).join(', ').slice(0, 200)
}
