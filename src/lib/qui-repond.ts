// Rapport client enrichi (ligne 9, maquette validée le 15/12/2026) : « Qui répond le mieux ». Tout est en parts des résultats :
// aucun coût, aucun compte pub, aucune marge. Un bloc ne s'affiche que s'il y a assez de résultats pour être sûr.
import { resultatMeta } from './meta-libelles'

// Sous ce nombre de résultats, une part ne dit rien de sûr.
export const ASSEZ = 30

export type QuiRepondLu = {
  resultat_type: string
  // Combien de genres de résultat les campagnes comptent : au-delà d'un, on ne garde que le plus fréquent.
  genres: number
  total: number
  age_genre: [string, number][]
  regions: [string, number][]
  // Les clics (tous) par wilaya, des campagnes qui comptent ce résultat : Meta ne donne ni les appels, ni les
  // conversations, ni les prospects par wilaya ; le bloc « Wilayas » dit alors la part des clics, et le dit.
  regions_clics?: [string, number][]
  heures: [number, number][]
  pubs: number
  pubs_total: number
  // « plateformes » : pour la meilleure pub, [plateforme, résultats, impressions] ; vide tant que ce n'est pas lu.
  meilleur: { nom: string; genre: string; vignette: string; largeur: number | null; hauteur: number | null; resultats: number; plateformes?: [string, number, number][] } | null
  // Le rapport (fonction rapport_audience, 27/12/2026) : les campagnes qui comptent ce résultat, et les pubs classées par lui.
  campagnes?: number
  // « du » et « au » : les jours où la pub a dépensé dans la période (migration 20261228020000), pour nommer une pub au nom de note.
  classement?: { nom: string; genre: string; largeur: number | null; hauteur: number | null; resultats: number; du?: string | null; au?: string | null }[]
}

export type Barre = { nom: string; pct: number }
export type QuiRepond = {
  // « appels », « prospects » : ce que les parts comptent, et combien il y en a.
  resultats: string
  total: number
  ageGenre: Barre[] | null
  wilayas: Barre[] | null
  // De quoi les wilayas sont la part : des résultats (« appels »), ou des « clics » quand Meta ne donne pas ces résultats par wilaya.
  wilayasDe: string
  // La part de chaque heure, de 0 h à 23 h, et la phrase du créneau le plus fort.
  heures: { parts: number[]; creneau: string; phrase: string } | null
  meilleur: { nom: string; format: string; video: boolean; vignette: string; resultats: number; sur: number } | null
}

const GENRES: Record<string, string> = { male: 'Hommes', female: 'Femmes', unknown: 'Genre inconnu' }
const direAgeGenre = (cle: string) => {
  const [age, genre] = cle.split('|')
  return `${GENRES[genre] ?? 'Genre inconnu'} ${age === 'Unknown' || age === 'unknown' ? 'âge inconnu' : age}`
}
const direWilaya = (r: string) => (r === 'Unknown' || r === 'unknown' ? 'Inconnue' : r.replace(/ Province$/, '').replace(/^Algiers$/, 'Alger'))

// Les plus grandes parts, puis « Autres » : les pourcentages entiers font 100.
function barres(lignes: [string, number][], dire: (cle: string) => string, combien: number): Barre[] | null {
  const somme = lignes.reduce((s, [, n]) => s + n, 0)
  if (somme < ASSEZ) return null
  const tries = [...lignes].sort((a, b) => b[1] - a[1])
  const tete = tries.slice(0, combien).map(([cle, n]) => ({ nom: dire(cle), pct: Math.round((n / somme) * 100) }))
  const reste = 100 - tete.reduce((s, b) => s + b.pct, 0)
  return tries.length > combien && reste > 0 ? [...tete, { nom: 'Autres', pct: reste }] : tete
}

// « Un appel », « une conversation » : pour dire « un appel sur quatre ».
const UN: Record<string, string> = {
  appels: 'Un appel',
  prospects: 'Un prospect',
  conversations: 'Une conversation',
  achats: 'Un achat',
  inscriptions: 'Une inscription',
  installations: 'Une installation',
  interactions: 'Une interaction',
  ThruPlays: 'Un ThruPlay',
  'clics sur le lien': 'Un clic sur le lien',
  'vues de la page': 'Une vue de la page',
  'visites du profil': 'Une visite du profil',
  'personnes touchées': 'Une personne touchée',
  impressions: 'Une impression',
  résultats: 'Un résultat',
}
// Les heures : la part de chacune, et les trois heures de suite où il arrive le plus de résultats.
function heuresDe(lignes: [number, number][], resultats: string): QuiRepond['heures'] {
  const n = Array.from({ length: 24 }, (_, h) => lignes.find(([x]) => Number(x) === h)?.[1] ?? 0)
  const somme = n.reduce((s, x) => s + x, 0)
  if (somme < ASSEZ) return null
  let debut = 0
  let mieux = -1
  for (let h = 0; h < 24; h += 1) {
    const s = n[h] + n[(h + 1) % 24] + n[(h + 2) % 24]
    if (s > mieux) {
      mieux = s
      debut = h
    }
  }
  const part = mieux / somme
  // « de 21 h à minuit », « de minuit à 3 h ».
  const heure = (h: number) => (h % 24 === 0 ? 'minuit' : `${h % 24} h`)
  const sur = part >= 0.45 ? 'deux' : part >= 0.3 ? 'trois' : part >= 0.225 ? 'quatre' : part >= 0.18 ? 'cinq' : ''
  return {
    parts: n.map((x) => Math.round((x / somme) * 1000) / 10),
    creneau: `Le plus fort : de ${heure(debut)} à ${heure(debut + 3)}.`,
    phrase: sur && UN[resultats] ? `${UN[resultats]} sur ${sur} arrive à ces heures\u2011là.` : `${Math.round(part * 100)} % des ${resultats} arrivent à ces heures\u2011là.`,
  }
}

// « Vidéo verticale », « Image carrée » : ce que le client reconnaît.
export function formatDe(genre: string, largeur: number | null, hauteur: number | null) {
  const quoi = genre === 'video' ? 'Vidéo' : genre === 'image' ? 'Image' : ''
  if (!quoi) return 'Publicité'
  if (!largeur || !hauteur) return quoi
  const r = largeur / hauteur
  return `${quoi} ${r < 0.9 ? 'verticale' : r > 1.1 ? 'horizontale' : 'carrée'}`
}

// « Instagram », « Facebook et Instagram » : où la pub a répondu. Une deuxième plateforme se dit dès un quart des résultats
// (ou des impressions, quand Meta ne donne pas les résultats par plateforme).
const PLATEFORMES: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', audience_network: 'Audience Network', messenger: 'Messenger', threads: 'Threads', whatsapp: 'WhatsApp' }
function plateformesDe(lues: [string, number, number][] | undefined) {
  const connues = (lues ?? []).filter(([p]) => PLATEFORMES[p])
  const parResultats = connues.some(([, r]) => r > 0)
  const parts = connues.map(([p, r, vues]) => ({ nom: PLATEFORMES[p], n: parResultats ? r : vues })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)
  const somme = parts.reduce((s, x) => s + x.n, 0)
  if (somme <= 0) return ''
  return parts.length > 1 && parts[1].n / somme >= 0.25 ? `${parts[0].nom} et ${parts[1].nom}` : parts[0].nom
}

export function composer(lu: QuiRepondLu): QuiRepond | null {
  if (!lu.resultat_type || lu.total <= 0) return null
  const nom = resultatMeta(lu.resultat_type)
  const resultats = /[._]/.test(nom) ? 'résultats' : nom
  const m = lu.meilleur
  const ou = m ? plateformesDe(m.plateformes) : ''
  // Une seule wilaya, ou presque (une campagne locale) : rien à comparer, le bloc ne s'affiche pas.
  const plusieurs = (b: Barre[] | null) => (b && b.length >= 2 && b[0].pct < 95 ? b : null)
  const parResultats = plusieurs(barres(lu.regions, direWilaya, 5))
  const parClics = parResultats ? null : plusieurs(barres(lu.regions_clics ?? [], direWilaya, 5))
  return {
    resultats,
    total: lu.total,
    ageGenre: barres(lu.age_genre, direAgeGenre, 6),
    wilayas: parResultats ?? parClics,
    wilayasDe: parResultats ? resultats : 'clics',
    heures: heuresDe(lu.heures, resultats),
    // Le meilleur créatif : dès qu'il y a de quoi comparer (deux pubs) et assez de résultats. « sur » : le total du titre
    // (une pub supprimée chez Meta compte dans le total des campagnes, pas dans celui des pubs).
    meilleur: m && lu.pubs >= 2 && lu.pubs_total >= ASSEZ ? { nom: m.nom || 'Publicité sans nom', format: `${formatDe(m.genre, m.largeur, m.hauteur)}${ou ? `, ${ou}` : ''}`, video: m.genre === 'video', vignette: m.vignette, resultats: m.resultats, sur: Math.max(lu.total, lu.pubs_total) } : null,
  }
}
