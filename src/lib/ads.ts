// Le plan média : listes des menus déroulants, noms composés, coûts de la période et objectifs calculés.
// Les budgets pub et les coûts sont en dollars.

export const PLATEFORMES = ['Meta', 'TikTok', 'Google Ads', 'Snapchat', 'LinkedIn', 'YouTube'] as const

// Chaque objectif a son résultat (« conversations »), et son coût : pour mille impressions (CPM), ou par résultat.
export type Objectif = { nom: string; resultats: string; par: string; cpm: boolean }
export const OBJECTIFS: Objectif[] = [
  { nom: 'Notoriété', resultats: 'impressions', par: '', cpm: true },
  { nom: 'Trafic', resultats: 'clics', par: 'clic', cpm: false },
  { nom: 'Interactions', resultats: 'interactions', par: 'interaction', cpm: false },
  { nom: 'Interactions par message', resultats: 'conversations', par: 'conversation', cpm: false },
  { nom: 'Prospects', resultats: 'prospects', par: 'prospect', cpm: false },
  { nom: 'Ventes', resultats: 'ventes', par: 'vente', cpm: false },
  { nom: 'Ventes par message', resultats: 'conversations', par: 'conversation', cpm: false },
  { nom: 'Vues de vidéo', resultats: 'vues de vidéo', par: 'vue', cpm: false },
  { nom: 'Appels WhatsApp', resultats: 'conversations', par: 'conversation', cpm: false },
]
export const trouverObjectif = (nom: string) => OBJECTIFS.find((o) => o.nom === nom)

// Devises proposées pour un compte pub (on peut en taper une autre).
export const DEVISES = ['Dollar', 'AED', 'Roupie', 'Euro']

// Wilayas proposées pour la zone d'une campagne (on peut en taper plusieurs, séparées par une virgule).
export const ZONES = ['Toute l’Algérie', 'Alger', 'Blida', 'Chlef', 'Oran', 'Constantine', 'Sétif', 'Annaba', 'Tizi Ouzou', 'Béjaïa', 'Tlemcen', 'Batna', 'Boumerdès', 'Tipaza']

// Les lieux qu'on peut viser, comme dans Meta : des pays, et les wilayas d'Algérie.
export const PAYS = ['Algérie', 'France', 'Tunisie', 'Maroc', 'Libye', 'Mauritanie', 'Égypte', 'Belgique', 'Suisse', 'Espagne', 'Italie', 'Allemagne', 'Royaume-Uni', 'Canada', 'États-Unis', 'Turquie', 'Émirats arabes unis', 'Arabie saoudite', 'Qatar', 'Sénégal', 'Côte d’Ivoire', 'Mali', 'Niger']
export const WILAYAS = ['Adrar', 'Chlef', 'Laghouat', 'Oum El Bouaghi', 'Batna', 'Béjaïa', 'Biskra', 'Béchar', 'Blida', 'Bouira', 'Tamanrasset', 'Tébessa', 'Tlemcen', 'Tiaret', 'Tizi Ouzou', 'Alger', 'Djelfa', 'Jijel', 'Sétif', 'Saïda', 'Skikda', 'Sidi Bel Abbès', 'Annaba', 'Guelma', 'Constantine', 'Médéa', 'Mostaganem', 'M’Sila', 'Mascara', 'Ouargla', 'Oran', 'El Bayadh', 'Illizi', 'Bordj Bou Arréridj', 'Boumerdès', 'El Tarf', 'Tindouf', 'Tissemsilt', 'El Oued', 'Khenchela', 'Souk Ahras', 'Tipaza', 'Mila', 'Aïn Defla', 'Naâma', 'Aïn Témouchent', 'Ghardaïa', 'Relizane', 'Timimoun', 'Bordj Badji Mokhtar', 'Ouled Djellal', 'Béni Abbès', 'In Salah', 'In Guezzam', 'Touggourt', 'Djanet', 'El M’Ghair', 'El Meniaa']

// Une zone s'écrit « Alger, Blida, sauf Oran » : les lieux inclus, puis les lieux exclus.
export function lireZone(zone: string): { inclus: string[]; exclus: string[] } {
  const [a, b = ''] = zone.split(/,?\s*sauf\s+/)
  const liste = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean)
  return { inclus: liste(a), exclus: liste(b) }
}
export const ecrireZone = (inclus: string[], exclus: string[]) => [inclus.join(', '), exclus.length ? `sauf ${exclus.join(', ')}` : ''].filter(Boolean).join(', ')

// Trimestre d'un jour (AAAA-MM-JJ) : « 2026-T4 », et son nom : « 4e trimestre 2026 ».
export const trimestreDe = (jour: string) => `${jour.slice(0, 4)}-T${Math.ceil(Number(jour.slice(5, 7)) / 3)}`
export const nomTrimestre = (t: string) => `${t.slice(6) === '1' ? '1er' : `${t.slice(6)}e`} trimestre ${t.slice(0, 4)}`

// Premier et dernier jour d'un trimestre (« 2026-T4 » : du 2026-10-01 au 2026-12-31).
export const bornesTrimestre = (t: string): [string, string] => {
  const n = Math.min(4, Math.max(1, Number(t.slice(6)) || 1))
  return [`${t.slice(0, 4)}-${String(n * 3 - 2).padStart(2, '0')}-01`, `${t.slice(0, 4)}-${['03-31', '06-30', '09-30', '12-31'][n - 1]}`]
}

// Coût en dollars : quatre décimales sous 10 cents (0,0030), deux au-dessus (1,20).
export const ecrireCout = (n: number) => (n < 0.1 ? n.toFixed(4) : n.toFixed(2)).replace('.', ',')
// « CPM 1,20 $ » ou « 0,60 $ par conversation ».
export const nomCout = (cout: number, o: Pick<Objectif, 'cpm' | 'par'> | undefined) =>
  o?.cpm ? `CPM ${ecrireCout(cout)} $` : `${ecrireCout(cout)} $${o?.par ? ` par ${o.par}` : ''}`
// « CPM » ou « Par conversation ».
export const uniteCout = (o: Pick<Objectif, 'cpm' | 'par'> | undefined) => (o?.cpm ? 'CPM' : o?.par ? `Par ${o.par}` : 'Par résultat')

// Coût réel constaté : le dépensé divisé par le résultat (pour mille impressions au CPM). Rien sans résultat.
export const coutReel = (depense: number, resultat: number, cpm: boolean) =>
  resultat > 0 && depense > 0 ? (cpm ? (depense / resultat) * 1000 : depense / resultat) : null
// Écart du coût réel avec le coût réglé : « −8 %, moins cher », « +3 %, plus cher », « Pareil ».
export const ecartCout = (reel: number, regle: number) => {
  const p = regle > 0 ? Math.round((reel / regle - 1) * 100) : 0
  return p === 0 ? 'Pareil' : `${p > 0 ? '+' : '−'}${Math.abs(p)}\u00A0%, ${p > 0 ? 'plus cher' : 'moins cher'}`
}

// Objectif calculé d'un budget pub : au CPM, par milliers d'impressions entiers ; sinon, le budget divisé par le coût.
export const objectifCalcule = (budgetUsd: number, cout: number, cpm: boolean) =>
  cout > 0 ? (cpm ? Math.floor(budgetUsd / cout) * 1000 : Math.round(budgetUsd / cout)) : 0

// ---------- Noms composés ----------

const sansAccents = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '')
const colle = (t: string) => t.trim().replace(/\s+/g, '-')

// Nom d'une campagne : numéro du budget (sans espace), date, plateforme, objectif, numéro d'ordre.
// La zone n'y est pas : elle peut changer en cours de route.
export const nomCampagne = (budget: string, date: string, plateforme: string, objectif: string, ordre: number) =>
  `${budget.replace(/\s+/g, '')}_${date}_${colle(plateforme)}_${colle(objectif)}_${ordre}`
// Ad set et ad : le nom de la campagne, puis _AS1, puis _AS1_AD1.
export const nomAdSet = (campagne: string, ordre: number) => `${campagne}_AS${ordre}`
export const nomAd = (campagne: string, adset: number, ad: number) => `${campagne}_AS${adset}_AD${ad}`

// UTM d'un ad dont la destination est un site web : la source vient de la plateforme, la campagne vient du nom,
// et le contenu dit sa place dans la campagne (as1_ad1). Tout en minuscules, sans accents.
export const utmAd = (plateforme: string, campagne: string, adset: number, ad: number) => ({
  source: sansAccents(plateforme).toLowerCase().replace(/\s+/g, ''),
  medium: 'paid_social',
  campaign: sansAccents(campagne).toLowerCase(),
  content: `as${adset}_ad${ad}`,
})
export const lienFinal = (url: string, u: ReturnType<typeof utmAd>) =>
  `${url}${url.includes('?') ? '&' : '?'}utm_source=${u.source}&utm_medium=${u.medium}&utm_campaign=${encodeURIComponent(u.campaign)}&utm_content=${u.content}`

export const LIENS: [string, string][] = [
  ['site', 'Site web'],
  ['whatsapp', 'WhatsApp'],
  ['autre', 'Autre lien'],
  ['aucun', 'Pas de lien'],
]
export const CREATIFS: [string, string][] = [
  ['afournir', 'À fournir'],
  ['recu', 'Reçu'],
  ['valide', 'Validé'],
]
export const ETATS_CAMPAGNE: Record<string, string> = { alancer: 'À lancer', encours: 'En cours', pause: 'En pause', terminee: 'Terminée' }

// Mes limites par plateforme : [ad sets par campagne, ads par ad set] ; null = pas de limite.
export type Limites = Record<string, [number | null, number | null]>
export const limiteDe = (limites: Limites, plateforme: string): [number | null, number | null] => limites[plateforme] ?? [null, null]

// ---------- Résultats et suivi ----------

type AdsSuivis = { adsets: { ads: { resultat: number; depense_usd: number; resultats_au: string | null }[] }[] }
// Le résultat et le dépensé d'une campagne : le total de ses ads.
export const resultatDe = (c: AdsSuivis) => c.adsets.reduce((s, a) => s + a.ads.reduce((t, x) => t + x.resultat, 0), 0)
export const depenseDe = (c: AdsSuivis) => Math.round(c.adsets.reduce((s, a) => s + a.ads.reduce((t, x) => t + x.depense_usd, 0), 0) * 100) / 100
// Date du dernier import reçu par une de ses ads.
export const importeAu = (c: AdsSuivis) => c.adsets.flatMap((a) => a.ads.map((x) => x.resultats_au ?? '')).sort().pop() || null

// En retard : la campagne n'est pas terminée, et son résultat avance moins vite que son budget.
export function avancement(c: { etat: string; budget_usd: number; objectif_calcule: number } & AdsSuivis) {
  const resultat = resultatDe(c)
  const depense = depenseDe(c)
  const partBudget = c.budget_usd > 0 ? Math.round((depense / c.budget_usd) * 100) : 0
  const partObjectif = c.objectif_calcule > 0 ? Math.round((resultat / c.objectif_calcule) * 100) : 0
  const depasse = c.objectif_calcule > 0 && resultat >= c.objectif_calcule
  const retard = c.etat !== 'terminee' && c.etat !== 'alancer' && !depasse && partObjectif < partBudget
  return { resultat, depense, partBudget, partObjectif, depasse, retard }
}

// Jours entre aujourd'hui et la date de fin prévue (négatif si elle est passée).
export const joursRestants = (fin: string, jour: string) => Math.round((Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${jour}T00:00:00Z`)) / 86400000)

// Les actions possibles sur une campagne, selon son état.
export const ACTIONS: Record<string, [string, string, string][]> = {
  alancer: [['lancer', 'Lancer', 'La campagne passe « En cours ».']],
  encours: [
    ['pause', 'Mettre en pause', 'La campagne passe « En pause ».'],
    ['arreter', 'Arrêter', 'Elle passe « Terminée » et ne garde que ce qu’elle a dépensé : le reste redevient à répartir.'],
  ],
  pause: [
    ['reprendre', 'Reprendre', 'La campagne repasse « En cours ».'],
    ['arreter', 'Arrêter', 'Elle passe « Terminée » et ne garde que ce qu’elle a dépensé : le reste redevient à répartir.'],
  ],
  terminee: [],
}

// Une demande de campagne envoyée par un client : une ligne « Libellé : valeur » par champ.
export function champsDemande(texte: string): Record<string, string> {
  const champs: Record<string, string> = {}
  for (const ligne of texte.split('\n')) {
    const i = ligne.indexOf(' : ')
    if (i > 0) champs[ligne.slice(0, i).trim()] = ligne.slice(i + 3).trim()
  }
  return champs
}
// « 15/12/2026 » devient « 2026-12-15 ».
export const jourDemande = (v?: string) => (v && /^\d{2}\/\d{2}\/\d{4}$/.test(v) ? v.split('/').reverse().join('-') : '')
