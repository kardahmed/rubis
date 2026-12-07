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

// Les placements, rangés comme dans la fiche validée.
export const PLACEMENTS_META: [groupe: string, placements: string[]][] = [
  ['Plateformes', ['Facebook', 'Instagram', 'Audience Network', 'WhatsApp', 'Threads', 'Messenger']],
  ['Fils', ['Fil Facebook', 'Fil Instagram', 'Marketplace', 'Explorer Instagram']],
  ['Stories, Statut et Reels', ['Stories Instagram', 'Reels Instagram', 'Stories Facebook', 'Statut WhatsApp']],
  ['Autres', ['Résultats de recherche', 'Vidéos in-stream']],
]
// Cochés au départ quand on passe en placements manuels.
export const PAR_DEFAUT = ['Facebook', 'Instagram', 'WhatsApp', 'Fil Facebook', 'Fil Instagram', 'Stories Instagram', 'Reels Instagram', 'Stories Facebook', 'Statut WhatsApp']
// Les publicités vers une messagerie ne passent pas partout : les autres placements sont grisés.
export const MESSAGERIES = ['WhatsApp', 'Messenger', 'Instagram Direct', 'Applications de messagerie']
const HORS_MESSAGERIE = ['Audience Network', 'Threads', 'Résultats de recherche', 'Vidéos in-stream']
// Depuis octobre 2026, Meta retire peu à peu, compte par compte, le choix des placements de l'ad set pour Interactions,
// Prospects, Ventes et Promotion d'app (Notoriété et Trafic le gardent). Rubis laisse toujours choisir (décidé le 07/12/2026) :
// si le compte ne l'a plus, Meta refuse à l'envoi et Rubis montre sa réponse.
export const OBJECTIFS_PLACEMENTS_LIBRES = ['Notoriété', 'Trafic']
export const placementsLibres = (objectif: string) => Boolean(objectif) || true
export const placementsEnRetrait = (objectif: string) => Boolean(objectif) && !OBJECTIFS_PLACEMENTS_LIBRES.includes(objectif.split(' · ')[0])
export const compatible = (lieu: string, placement: string) => !(MESSAGERIES.includes(lieu) && HORS_MESSAGERIE.includes(placement))

// Le ciblage écrit en une ligne, pour les listes : « Femmes, 25 à 45 ans, Alger, Blida, Pâtisserie ».
export function resumeAudience(a: AudienceMeta) {
  const genre = a.genre === 'femmes' ? 'Femmes' : a.genre === 'hommes' ? 'Hommes' : ''
  const age = a.age_de > 18 || a.age_a < 65 ? `${a.age_de} à ${a.age_a === 65 ? '65+' : a.age_a} ans` : ''
  return [a.advantage ? 'Advantage+' : '', genre, age, a.lieux, ...a.interets, ...a.audiences].filter(Boolean).join(', ').slice(0, 200)
}
