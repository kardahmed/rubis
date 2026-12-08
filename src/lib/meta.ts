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
export function lirePlacements(p: unknown): PlacementsMeta {
  const lu: PlacementsMeta = { mode: 'advantage', choisis: [], ...(p && typeof p === 'object' ? (p as Partial<PlacementsMeta>) : {}) }
  // Les anciens noms se lisent comme les nouveaux ; sans appareil choisi (avant le 07/12/2026), les deux.
  const choisis = (Array.isArray(lu.choisis) ? lu.choisis : []).map((x) => ANCIENS_PLACEMENTS[x] ?? x)
  if (lu.mode === 'manuels' && !choisis.some((x) => APPAREILS.includes(x))) choisis.push(...APPAREILS)
  return { ...lu, choisis: [...new Set(choisis)] }
}

export const GENRES: [AudienceMeta['genre'], string][] = [
  ['tous', 'Tous les genres'],
  ['femmes', 'Femmes'],
  ['hommes', 'Hommes'],
]
export const LANGUES = ['Arabe', 'Français', 'Anglais', 'Espagnol', 'Italien', 'Allemand', 'Turc']
// Quelques pistes de ciblage avancé : on peut en taper d'autres.
export const INTERETS = ['Pâtisserie', 'Cuisine', 'Mode', 'Beauté', 'Parfums', 'Immobilier', 'Décoration', 'Voyages', 'Sport', 'Technologie', 'Jeux vidéo', 'Automobile', 'Entrepreneuriat', 'Parents', 'Mariage', 'Étudiants', 'Achats en ligne']

// Les placements, rangés comme dans le gestionnaire de pubs de Meta (cloné le 07/12/2026) : les appareils, les plateformes,
// puis chaque emplacement avec sa plateforme. Une plateforme décochée grise ses emplacements, comme chez Meta.
// Chaque emplacement : sa plateforme et sa position dans l'API de Meta (placement targeting).
export const EMPLACEMENTS: { groupe: string; nom: string; plateforme: string; position: string }[] = [
  { groupe: 'Fils', nom: 'Fil Facebook', plateforme: 'Facebook', position: 'feed' },
  { groupe: 'Fils', nom: 'Fil du profil Facebook', plateforme: 'Facebook', position: 'profile_feed' },
  { groupe: 'Fils', nom: 'Fil Instagram', plateforme: 'Instagram', position: 'stream' },
  { groupe: 'Fils', nom: 'Fil du profil Instagram', plateforme: 'Instagram', position: 'profile_feed' },
  { groupe: 'Fils', nom: 'Marketplace Facebook', plateforme: 'Facebook', position: 'marketplace' },
  { groupe: 'Fils', nom: 'Colonne de droite Facebook', plateforme: 'Facebook', position: 'right_hand_column' },
  { groupe: 'Fils', nom: 'Accueil d’Explorer Instagram', plateforme: 'Instagram', position: 'explore_home' },
  { groupe: 'Fils', nom: 'Notifications Facebook', plateforme: 'Facebook', position: 'notification' },
  { groupe: 'Fils', nom: 'Fil Threads', plateforme: 'Threads', position: 'threads_stream' },
  { groupe: 'Stories, Statut et Reels', nom: 'Stories Instagram', plateforme: 'Instagram', position: 'story' },
  { groupe: 'Stories, Statut et Reels', nom: 'Stories Facebook', plateforme: 'Facebook', position: 'story' },
  { groupe: 'Stories, Statut et Reels', nom: 'Stories Messenger', plateforme: 'Messenger', position: 'story' },
  { groupe: 'Stories, Statut et Reels', nom: 'Reels Instagram', plateforme: 'Instagram', position: 'reels' },
  { groupe: 'Stories, Statut et Reels', nom: 'Reels du profil Instagram', plateforme: 'Instagram', position: 'profile_reels' },
  { groupe: 'Stories, Statut et Reels', nom: 'Reels Facebook', plateforme: 'Facebook', position: 'facebook_reels' },
  { groupe: 'Stories, Statut et Reels', nom: 'Statut WhatsApp', plateforme: 'WhatsApp', position: 'status' },
  { groupe: 'Vidéos in-stream et Reels', nom: 'Vidéos in-stream Facebook', plateforme: 'Facebook', position: 'instream_video' },
  { groupe: 'Vidéos in-stream et Reels', nom: 'Publicités dans les Reels Facebook', plateforme: 'Facebook', position: 'facebook_reels_overlay' },
  { groupe: 'Résultats de recherche', nom: 'Résultats de recherche Facebook', plateforme: 'Facebook', position: 'search' },
  { groupe: 'Résultats de recherche', nom: 'Résultats de recherche Instagram', plateforme: 'Instagram', position: 'ig_search' },
  { groupe: 'Messages', nom: 'Messages sponsorisés Messenger', plateforme: 'Messenger', position: 'sponsored_messages' },
  { groupe: 'Applications et sites', nom: 'Audience Network natif, bannière et interstitiel', plateforme: 'Audience Network', position: 'classic' },
  { groupe: 'Applications et sites', nom: 'Vidéos avec récompense Audience Network', plateforme: 'Audience Network', position: 'rewarded_video' },
]
export const APPAREILS = ['Mobile', 'Ordinateur']
export const PLATEFORMES_META = ['Facebook', 'Instagram', 'Audience Network', 'Messenger', 'Threads', 'WhatsApp']
const GROUPES = [...new Set(EMPLACEMENTS.map((e) => e.groupe))]
export const PLACEMENTS_META: [groupe: string, placements: string[]][] = [
  ['Appareils', APPAREILS],
  ['Plateformes', PLATEFORMES_META],
  ...GROUPES.map((g) => [g, EMPLACEMENTS.filter((e) => e.groupe === g).map((e) => e.nom)] as [string, string[]]),
]
// Les anciens noms (avant le 07/12/2026), lus comme les nouveaux.
export const ANCIENS_PLACEMENTS: Record<string, string> = { Marketplace: 'Marketplace Facebook', 'Résultats de recherche': 'Résultats de recherche Facebook', 'Vidéos in-stream': 'Vidéos in-stream Facebook' }
export const plateformeDe = (nom: string) => EMPLACEMENTS.find((e) => e.nom === nom)?.plateforme ?? null
// Cochés au départ quand on passe en placements manuels : tout, comme chez Meta.
export const PAR_DEFAUT = [...APPAREILS, ...PLATEFORMES_META, ...EMPLACEMENTS.map((e) => e.nom)]
// Les publicités vers une messagerie ne passent pas partout : les autres placements sont grisés.
export const MESSAGERIES = ['WhatsApp', 'Messenger', 'Instagram Direct', 'Applications de messagerie']
const HORS_MESSAGERIE = ['Audience Network', 'Threads', 'Fil Threads', 'Résultats de recherche Facebook', 'Résultats de recherche Instagram', 'Vidéos in-stream Facebook', 'Publicités dans les Reels Facebook', 'Notifications Facebook', 'Colonne de droite Facebook', 'Audience Network natif, bannière et interstitiel', 'Vidéos avec récompense Audience Network']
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

// Les boutons d'action proposés sur un ad, comme dans Meta.
export const CTAS: [string, string][] = [
  ['', 'Automatique (selon la destination)'],
  ['LEARN_MORE', 'En savoir plus'],
  ['SHOP_NOW', 'Acheter'],
  ['ORDER_NOW', 'Commander'],
  ['BUY_NOW', 'Acheter maintenant'],
  ['SIGN_UP', 'S’inscrire'],
  ['SUBSCRIBE', 'S’abonner'],
  ['CONTACT_US', 'Nous contacter'],
  ['GET_QUOTE', 'Demander un devis'],
  ['APPLY_NOW', 'Postuler'],
  ['BOOK_TRAVEL', 'Réserver'],
  ['GET_OFFER', 'Voir l’offre'],
  ['DOWNLOAD', 'Télécharger'],
  ['INSTALL_MOBILE_APP', 'Installer'],
  ['WATCH_MORE', 'Regarder plus'],
  ['SEND_WHATSAPP_MESSAGE', 'Envoyer un message WhatsApp'],
  ['CALL_NOW', 'Appeler'],
]

