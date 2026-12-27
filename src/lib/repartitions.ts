import { dateFr } from './calculs'
import { SEUILS, ecartSur } from './creatifs'
import { lireTauxDuJour, toutes } from './donnees-buying'
import type { Periode } from './periodes'
import { createClient } from './supabase/server'

// Media buying, Répartition (validé le 15/12/2026) : chaque ligne découpée par âge, genre, placement, wilaya, jour ou heure,
// comme dans le gestionnaire de Meta. Les chiffres sont ceux que Rubis lit chaque heure et range par ad set et par jour.
// En plus de Meta : un badge de décision sur chaque segment, avec les règles de l'écran Créatifs.

export type CleRepartition = 'age' | 'genre' | 'age_genre' | 'plateforme' | 'placement' | 'appareil' | 'pays' | 'wilaya' | 'jour' | 'heure'
export type NiveauRepartition = 'campagne' | 'adset' | 'ad'
// « niveaux » : où Rubis a ces chiffres. Par ad set : meta_repartitions (lu depuis le début). Par pub, et pour le pays et l'appareil :
// meta_repartitions_ads (lu depuis le 15/12/2026, le passé se remplit à chaque lecture). Les heures sont lues par campagne.
const TOUS: NiveauRepartition[] = ['campagne', 'adset', 'ad']
export const REPARTITIONS: { cle: CleRepartition; nom: string; groupe: string; badges: boolean; niveaux: NiveauRepartition[] }[] = [
  { cle: 'age', nom: 'Âge', groupe: 'Qui', badges: true, niveaux: TOUS },
  { cle: 'genre', nom: 'Genre', groupe: 'Qui', badges: true, niveaux: TOUS },
  { cle: 'age_genre', nom: 'Âge et genre', groupe: 'Qui', badges: true, niveaux: TOUS },
  { cle: 'plateforme', nom: 'Plateforme', groupe: 'Où', badges: true, niveaux: TOUS },
  { cle: 'placement', nom: 'Placement', groupe: 'Où', badges: true, niveaux: TOUS },
  { cle: 'appareil', nom: 'Appareil', groupe: 'Où', badges: true, niveaux: TOUS },
  { cle: 'pays', nom: 'Pays', groupe: 'Où', badges: true, niveaux: TOUS },
  { cle: 'wilaya', nom: 'Wilaya', groupe: 'Où', badges: true, niveaux: TOUS },
  { cle: 'jour', nom: 'Jour', groupe: 'Quand', badges: false, niveaux: TOUS },
  { cle: 'heure', nom: 'Heure', groupe: 'Quand', badges: false, niveaux: ['campagne'] },
]

// Les badges d'un segment : les règles de Créatifs, comparées à la moyenne de la ligne. Un segment s'exclut, il ne se coupe pas.
export type BadgeSegment = 'gagnant' | 'pousser' | 'volume' | 'exclure' | 'tot'
export const BADGES_SEGMENT: Record<BadgeSegment, { nom: string; regle: string; ton: string }> = {
  gagnant: { nom: 'Gagnant', regle: 'Au moins 10 résultats, coût 15 % sous la moyenne de la ligne, écart sûr. Pousse-le.', ton: 'ok' },
  pousser: { nom: 'À pousser', regle: 'Moins cher que la moyenne, mais peu de budget ou écart pas encore sûr. Teste-le à part.', ton: 'ok' },
  volume: { nom: 'Porte le volume', regle: 'Plus de la moitié du budget, au coût moyen à 15 % près. Garde-le.', ton: 'noir' },
  exclure: { nom: 'À exclure', regle: '3 fois le coût moyen dépensé sans résultat, ou coût 30 % au-dessus avec un écart sûr. Toi seul l’exclus.', ton: 'alerte' },
  tot: { nom: 'Trop tôt', regle: 'Moins de 10 résultats. Attends.', ton: 'neutre' },
}

export type Segment = {
  cle: string
  nom: string
  depense: number
  dollars: number | null
  impressions: number
  clics: number
  clics_lien: number
  resultats: number | null
  resultat_type: string
  part: number
  badge: BadgeSegment | null
  pourquoi: string
}
export type Repartition = { segments: Map<string, Segment[]>; premier: string | null }

const GENRES: Record<string, string> = { male: 'Hommes', female: 'Femmes', unknown: 'Genre non précisé' }
const PLATEFORMES: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', audience_network: 'Audience Network', messenger: 'Messenger', threads: 'Threads', whatsapp: 'WhatsApp', unknown: 'Inconnue' }
const POSITIONS: Record<string, string> = {
  feed: 'Fil',
  threads_feed: 'Fil',
  instagram_reels: 'Reels',
  facebook_reels: 'Reels',
  instagram_stories: 'Stories',
  facebook_stories: 'Stories',
  messenger_stories: 'Stories',
  status: 'Statut',
  marketplace: 'Marketplace',
  search: 'Recherche',
  instagram_search: 'Recherche',
  instream_video: 'Vidéos in-stream',
  facebook_profile_feed: 'Fil du profil',
  instagram_profile_feed: 'Fil du profil',
  instagram_explore: 'Explorer',
  instagram_explore_grid_home: 'Explorer, accueil',
  facebook_reels_overlay: 'Pubs sur les Reels',
  facebook_notification: 'Notifications',
  an_classic: 'Natif, bannière et interstitiel',
  rewarded_video: 'Vidéo avec récompense',
  right_hand_column: 'Colonne de droite',
  biz_disco_feed: 'Fil des entreprises',
  messenger_inbox: 'Boîte de réception',
  unknown: 'Inconnu',
}
const lisible = (s: string) => s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const age = (a: string) => (a === 'Unknown' || a === 'unknown' ? 'Âge inconnu' : a === '65+' ? '65 ans et plus' : `${a} ans`)
const APPAREILS: Record<string, string> = { iphone: 'iPhone', ipad: 'iPad', ipod: 'iPod', android_smartphone: 'Téléphone Android', android_tablet: 'Tablette Android', desktop: 'Ordinateur', other: 'Autre' }
const nomsPays = new Intl.DisplayNames(['fr'], { type: 'region' })
const pays = (c: string) => {
  if (!/^[A-Za-z]{2}$/.test(c)) return c === 'unknown' || c === 'Unknown' ? 'Inconnu' : c
  try {
    return nomsPays.of(c.toUpperCase()) ?? c
  } catch {
    return c
  }
}
const wilaya = (r: string) => (r === 'Unknown' ? 'Inconnue' : r.replace(/ Province$/, '').replace(/^Algiers$/, 'Alger'))

// La clé gardée en base (« 25-34|male », « facebook|feed ») devient la clé et le nom du segment demandé.
const LIRE: Record<Exclude<CleRepartition, 'jour' | 'heure'>, { genre: string; cle: (c: string) => string; nom: (k: string) => string }> = {
  age: { genre: 'age_genre', cle: (c) => c.split('|')[0], nom: age },
  genre: { genre: 'age_genre', cle: (c) => c.split('|')[1] ?? 'unknown', nom: (k) => GENRES[k] ?? lisible(k) },
  age_genre: { genre: 'age_genre', cle: (c) => c, nom: (k) => { const [a, g] = k.split('|'); return `${GENRES[g] ?? lisible(g ?? '')}, ${age(a)}` } },
  plateforme: { genre: 'emplacement', cle: (c) => c.split('|')[0], nom: (k) => PLATEFORMES[k] ?? lisible(k) },
  placement: { genre: 'emplacement', cle: (c) => c, nom: (k) => { const [p, e] = k.split('|'); return `${PLATEFORMES[p] ?? lisible(p)} · ${POSITIONS[e] ?? lisible(e ?? '')}` } },
  appareil: { genre: 'appareil', cle: (c) => c, nom: (k) => APPAREILS[k] ?? lisible(k) },
  pays: { genre: 'pays', cle: (c) => c, nom: pays },
  wilaya: { genre: 'region', cle: (c) => c, nom: wilaya },
}

// Le nom lisible d'une clé gardée en base (« 35-44|male » : « Hommes, 35-44 ans » ; « Algiers Province » : « Alger »).
export const nomSegment = (rep: Exclude<CleRepartition, 'jour' | 'heure'>, cle: string) => LIRE[rep].nom(LIRE[rep].cle(cle))

type Brut = { parent: string; compte_id: string; jour: string; cle: string; depense: number; impressions: number; clics: number; clics_lien: number; resultats: number | null; resultat_type: string }
const COLONNE: Record<NiveauRepartition, 'campagne_id' | 'adset_id' | 'ad_id'> = { campagne: 'campagne_id', adset: 'adset_id', ad: 'ad_id' }
const CHAMPS = 'compte_id,jour,depense,impressions,clics,clics_lien,resultats,resultat_type'

// Les segments de chaque ligne affichée (campagne, ad set ou pub), sur la période. « tout » : sans plafond de lignes.
export async function lireRepartition(rep: CleRepartition, niveau: NiveauRepartition, parents: { id: string; devise: string }[], periode: Periode, tout = false): Promise<Repartition> {
  const vide: Repartition = { segments: new Map(), premier: null }
  const def = REPARTITIONS.find((r) => r.cle === rep)
  if (!def || !def.niveaux.includes(niveau) || parents.length === 0) return vide
  const supabase = await createClient()
  const col = COLONNE[niveau]
  const ids = parents.map((p) => p.id)
  const bruts: Brut[] = []
  for (let i = 0; i < ids.length; i += 100) {
    const paquet = ids.slice(i, i + 100)
    type Ligne = Omit<Brut, 'parent' | 'cle'> & { campagne_id?: string; adset_id?: string; ad_id?: string; cle?: string; heure?: number }
    const lignes = await toutes<Ligne>('Lecture des répartitions', (de, a) => {
      // Par pub, et pour le pays et l'appareil : la table lue pub par pub. Sinon celle des ad sets, complète depuis le début.
      const parPub = niveau === 'ad' || rep === 'pays' || rep === 'appareil'
      const table = rep === 'jour' ? 'meta_jours' : rep === 'heure' ? 'meta_heures' : parPub ? 'meta_repartitions_ads' : 'meta_repartitions'
      let q = supabase.from(table).select(`${col},${CHAMPS}${rep === 'jour' ? '' : rep === 'heure' ? ',heure' : ',cle'}`).in(col, paquet).lte('jour', periode.jusqua)
      if (periode.depuis) q = q.gte('jour', periode.depuis)
      if (rep !== 'jour' && rep !== 'heure') q = q.eq('genre', LIRE[rep].genre)
      // Un ordre complet (la clé de chaque table), pour que les pages de 1 000 lignes ne se chevauchent pas.
      const ordonne = rep === 'jour' ? q.order('ad_id').order('jour') : rep === 'heure' ? q.order('campagne_id').order('jour').order('heure') : parPub ? q.order('ad_id').order('jour').order('cle') : q.order('adset_id').order('jour').order('cle')
      return ordonne.range(de, a) as unknown as PromiseLike<{ data: unknown; error: { message: string } | null }>
    })
    for (const l of lignes) bruts.push({ ...l, parent: String(l[col] ?? ''), cle: rep === 'jour' ? l.jour : rep === 'heure' ? String(l.heure ?? 0).padStart(2, '0') : LIRE[rep].cle(l.cle ?? '') })
  }
  if (bruts.length === 0) return vide
  const deviseDe = new Map(parents.map((p) => [p.id, p.devise]))
  const premier = bruts.reduce((m, b) => (b.jour < m ? b.jour : m), bruts[0].jour)
  const tauxDu = await lireTauxDuJour([...new Set(parents.map((p) => p.devise).filter((d) => d !== 'USD'))], periode.depuis ?? premier, periode.jusqua)
  const connus = new Map<string, number | null>()
  const taux = (devise: string, jour: string) => {
    const k = `${devise} ${jour}`
    if (!connus.has(k)) connus.set(k, tauxDu(devise, jour))
    return connus.get(k) ?? null
  }
  const parParent = new Map<string, Map<string, Segment>>()
  for (const b of bruts) {
    const segs = parParent.get(b.parent) ?? new Map<string, Segment>()
    const s = segs.get(b.cle) ?? { cle: b.cle, nom: '', depense: 0, dollars: 0, impressions: 0, clics: 0, clics_lien: 0, resultats: null, resultat_type: b.resultat_type, part: 0, badge: null, pourquoi: '' }
    const devise = deviseDe.get(b.parent) ?? 'USD'
    const depense = Number(b.depense)
    s.depense += depense
    if (s.dollars !== null) {
      if (devise === 'USD') s.dollars += depense
      else if (depense > 0) {
        const t = taux(devise, b.jour)
        s.dollars = t === null ? null : s.dollars + depense * t
      }
    }
    s.impressions += Number(b.impressions)
    s.clics += Number(b.clics)
    s.clics_lien += Number(b.clics_lien)
    if (b.resultats !== null) s.resultats = (s.resultats ?? 0) + Number(b.resultats)
    if (!s.resultat_type) s.resultat_type = b.resultat_type
    segs.set(b.cle, s)
    parParent.set(b.parent, segs)
  }
  const nom = (k: string) => (rep === 'jour' ? dateFr(k) : rep === 'heure' ? `${Number(k)} h` : LIRE[rep].nom(k))
  const ordre = (a: Segment, b: Segment) => (rep === 'jour' ? b.cle.localeCompare(a.cle) : rep === 'heure' || rep === 'age' || rep === 'age_genre' ? a.cle.localeCompare(b.cle, 'fr', { numeric: true }) : b.depense - a.depense)
  const plafond = tout ? 400 : rep === 'jour' ? 14 : rep === 'heure' ? 24 : 12
  const segments = new Map<string, Segment[]>()
  for (const [parent, segs] of parParent) {
    const liste = [...segs.values()].filter((s) => s.depense > 0 || s.impressions > 0)
    for (const s of liste) s.nom = nom(s.cle)
    const depense = liste.reduce((t, s) => t + s.depense, 0)
    const resultats = liste.reduce((t, s) => t + (s.resultats ?? 0), 0)
    const moyen = resultats > 0 ? depense / resultats : null
    for (const s of liste) {
      s.part = depense > 0 ? s.depense / depense : 0
      if (def.badges && liste.length > 1) decider(s, moyen)
    }
    // Trop de lignes : les plus grosses dépenses (ou les jours les plus récents), et le reste en une ligne.
    let gardes = liste
    if (liste.length > plafond) {
      const tri = [...liste].sort((a, b) => (rep === 'jour' ? b.cle.localeCompare(a.cle) : b.depense - a.depense))
      const reste = tri.slice(plafond)
      const autres: Segment = { cle: '~autres', nom: rep === 'jour' ? `${reste.length} jours plus anciens` : `${reste.length} autres`, depense: 0, dollars: 0, impressions: 0, clics: 0, clics_lien: 0, resultats: null, resultat_type: reste[0].resultat_type, part: 0, badge: null, pourquoi: '' }
      for (const r of reste) {
        autres.depense += r.depense
        autres.dollars = autres.dollars === null || r.dollars === null ? null : autres.dollars + r.dollars
        autres.impressions += r.impressions
        autres.clics += r.clics
        autres.clics_lien += r.clics_lien
        if (r.resultats !== null) autres.resultats = (autres.resultats ?? 0) + r.resultats
        autres.part += r.part
      }
      gardes = tri.slice(0, plafond)
      gardes.sort(ordre)
      gardes.push(autres)
    } else gardes.sort(ordre)
    segments.set(parent, gardes)
  }
  return { segments, premier }
}

// Le badge d'un segment, par rapport au coût moyen de sa ligne. Tout se compare dans la devise du compte.
// Aussi pour les segments de TikTok (lot E, maquette validée le 25/12/2026) : les mêmes règles.
export function decider(s: Pick<Segment, 'depense' | 'resultats' | 'part' | 'badge' | 'pourquoi'>, moyen: number | null) {
  // Sans aucun résultat sur la ligne (Meta ne les donne pas pour cette répartition), rien à comparer.
  if (!moyen) return
  const pct = (x: number) => `${Math.round(x * 100)} %`
  const r = s.resultats ?? 0
  const cout = r > 0 ? s.depense / r : null
  const attendu = s.depense / moyen
  const sur = ecartSur(r, attendu)
  if (r === 0 && s.depense >= 3 * moyen) {
    s.badge = 'exclure'
    s.pourquoi = `${(s.depense / moyen).toFixed(1).replace('.', ',')} fois le coût moyen dépensé, sans résultat`
  } else if (r < SEUILS.minResultats) {
    s.badge = 'tot'
    s.pourquoi = r ? `${r} résultat${r > 1 ? 's' : ''} sur les ${SEUILS.minResultats} qu’il faut` : 'Aucun résultat pour l’instant'
  } else if (cout! > moyen * (1 + SEUILS.couper) && sur) {
    s.badge = 'exclure'
    s.pourquoi = cout! >= moyen * 2 ? `${(cout! / moyen).toFixed(1).replace('.', ',').replace(/,0$/, '')} fois le coût moyen, écart sûr` : `${pct(cout! / moyen - 1)} plus cher, écart sûr`
  } else if (cout! <= moyen * (1 - SEUILS.gagnant) && sur) {
    s.badge = 'gagnant'
    s.pourquoi = `${pct(1 - cout! / moyen)} moins cher, écart sûr`
  } else if (s.part >= SEUILS.volume && Math.abs(cout! / moyen - 1) <= SEUILS.volumeEcart) {
    s.badge = 'volume'
    s.pourquoi = `${pct(s.part)} du budget, au coût moyen`
  } else if (cout! < moyen) {
    s.badge = 'pousser'
    s.pourquoi = sur ? `${pct(1 - cout! / moyen)} moins cher que la moyenne` : 'Moins cher, écart pas encore sûr'
  }
}
