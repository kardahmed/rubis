import { lireNiveau, type ChiffresPeriode, type Periode } from './donnees-buying'
import type { CampagneMeta } from './donnees-campagnes-meta'
import { appelerMeta } from './meta-api'
import { createClient } from './supabase/server'

// L'écran Créatifs : chaque pub dans son ad set, avec un badge de décision (validé le 06/12/2026) et trois pastilles
// « pourquoi » pour les vidéos. On ne compare que dans un même ad set ; sous 10 résultats, pas de verdict.

export const SEUILS = { minResultats: 10, gagnant: 0.15, couper: 0.3, volume: 0.5, volumeEcart: 0.15, fatigue: 3, hausse: 0.25, pastille: 0.15 }
export type Badge = 'gagnant' | 'pousser' | 'volume' | 'fatigue' | 'baisse' | 'couper' | 'tot'
export const BADGES: Record<Badge, { nom: string; regle: string; faire: string; ton: string }> = {
  gagnant: { nom: 'Gagnant', regle: 'Au moins 10 résultats, coût 15 % sous la moyenne de l’ad set, écart sûr.', faire: 'Monte son budget.', ton: 'ok' },
  pousser: { nom: 'À pousser', regle: 'Moins chère que la moyenne, mais peu de budget ou écart pas encore sûr.', faire: 'Donne-lui son propre ad set.', ton: 'ok' },
  volume: { nom: 'Porte le volume', regle: 'Plus de la moitié du budget de l’ad set, au coût moyen à 15 % près.', faire: 'Garde-la, surveille son coût.', ton: 'noir' },
  fatigue: { nom: 'Fatigué', regle: 'Répétition au-dessus de 3 et coût en hausse de 25 % sur 7 jours.', faire: 'Prépare une nouvelle version du même concept.', ton: 'attention' },
  baisse: { nom: 'En baisse', regle: 'Coût en hausse de 25 % sur 7 jours, écart sûr, sans répétition élevée.', faire: 'Regarde ce qui a changé.', ton: 'attention' },
  couper: { nom: 'À couper', regle: '3 fois le coût moyen dépensé sans résultat, ou coût 30 % au-dessus avec un écart sûr.', faire: 'Toi seul l’arrêtes.', ton: 'alerte' },
  tot: { nom: 'Trop tôt', regle: 'Moins de 10 résultats.', faire: 'Attends.', ton: 'neutre' },
}
export type Note = 'forte' | 'moyenne' | 'faible' | null

export type Pub = {
  id: string
  nom: string
  concept: string
  personne: string
  etat: string
  genre: 'video' | 'image' | ''
  vignette: string | null
  texte: string
  chiffres: ChiffresPeriode | null
  dollars: number
  resultats: number
  cout: number | null
  part: number
  rang: number | null
  badge: Badge
  pourquoi: string
  accroche: number | null
  tenue: number | null
  appel: number | null
  notes: { accroche: Note; tenue: Note; appel: Note }
  retention: number[] | null
}
export type AdSetCreatifs = { id: string; nom: string; pubs: Pub[]; dollars: number; resultats: number; cout: number | null; accroche: number | null }

// Un écart « sûr » : le nombre de résultats observé est loin de ce que la moyenne de l'ad set donnerait pour la même dépense.
export const ecartSur = (obs: number, attendu: number) => attendu > 0 && Math.abs(obs - attendu) / Math.sqrt(attendu) > 1.96

const decouper = (nom: string) => {
  const [concept, ...reste] = nom.split(/\s+-\s+/)
  return { concept: concept?.trim() ?? '', personne: reste.join(' - ').trim() }
}

const vues = new Map<string, { quand: number; v: { genre: Pub['genre']; vignette: string | null; texte: string } }>()
// La vignette, le genre et le texte de chaque pub, lus chez Meta (une heure en mémoire). Sans jeton : rien.
async function apparences(jeton: string | null, ids: string[]) {
  const sortie = new Map<string, { genre: Pub['genre']; vignette: string | null; texte: string }>()
  const aLire = ids.filter((id) => {
    const v = vues.get(id)
    if (v && Date.now() - v.quand < 3600_000) {
      sortie.set(id, v.v)
      return false
    }
    return true
  })
  if (!jeton) return sortie
  type Brut = { creative?: { thumbnail_url?: string; image_url?: string; body?: string; object_type?: string; video_id?: string } }
  const champs = 'creative.thumbnail_width(480).thumbnail_height(480){thumbnail_url,image_url,body,object_type,video_id}'
  const garder = (id: string, x: Brut) => {
    const c = x.creative ?? {}
    const v = { genre: (c.video_id || c.object_type === 'VIDEO' ? 'video' : 'image') as Pub['genre'], vignette: c.image_url ?? c.thumbnail_url ?? null, texte: c.body ?? '' }
    vues.set(id, { quand: Date.now(), v })
    sortie.set(id, v)
  }
  for (let i = 0; i < aLire.length; i += 40) {
    const lot = aLire.slice(i, i + 40)
    try {
      const r = await appelerMeta<Record<string, Brut>>('', { ids: lot.join(','), fields: champs }, { jeton })
      for (const [id, x] of Object.entries(r)) garder(id, x)
    } catch {
      // Une seule pub supprimée chez Meta fait refuser tout le lot : on relit alors pub par pub.
      await Promise.all(
        lot.map((id) =>
          appelerMeta<Brut>(id, { fields: champs }, { jeton })
            .then((x) => garder(id, x))
            .catch(() => null),
        ),
      )
    }
  }
  return sortie
}

type Jour = { ad_id: string; adset_id: string; jour: string; depense: number; impressions: number; couverture: number; clics_lien: number; resultats: number | null; vues_3s: number; thruplays: number; lectures: number; p25: number; p50: number; p75: number; p95: number; p100: number }

export async function lireCreatifs(c: CampagneMeta, periode: Periode, jeton: string | null): Promise<AdSetCreatifs[]> {
  const supabase = await createClient()
  const [ads, adsets] = await Promise.all([lireNiveau('ad', [c], periode), supabase.from('meta_adsets').select('id,nom').eq('campagne_id', c.id)])
  const nomAdset = new Map(((adsets.data ?? []) as { id: string; nom: string }[]).map((a) => [a.id, a.nom]))
  // Les chiffres jour par jour : vidéo (accroche, tenue, rétention) sur la période, et les 14 derniers jours pour la tendance.
  const depuis14 = new Date(Date.parse(`${periode.jusqua}T00:00:00Z`) - 13 * 86400000).toISOString().slice(0, 10)
  const debut = periode.depuis && periode.depuis < depuis14 ? periode.depuis : periode.depuis ? depuis14 : null
  const jours: Jour[] = []
  for (let de = 0; de < 30000; de += 1000) {
    let q = supabase.from('meta_jours').select('ad_id,adset_id,jour,depense,impressions,couverture,clics_lien,resultats,vues_3s,thruplays,lectures,p25,p50,p75,p95,p100').eq('campagne_id', c.id)
    if (debut) q = q.gte('jour', debut)
    const { data } = await q.lte('jour', periode.jusqua).order('ad_id').order('jour').range(de, de + 999)
    const page = (data ?? []) as Jour[]
    jours.push(...page)
    if (page.length < 1000) break
  }
  const dansPeriode = (j: Jour) => !periode.depuis || j.jour >= periode.depuis
  const vue = await apparences(jeton, ads.map((a) => a.id))
  const parAd = new Map<string, Jour[]>()
  for (const j of jours) parAd.set(j.ad_id, [...(parAd.get(j.ad_id) ?? []), j])
  const somme = (l: Jour[], k: keyof Jour) => l.reduce((s, x) => s + Number(x[k] ?? 0), 0)

  const groupes = new Map<string, Pub[]>()
  for (const a of ads) {
    const l = (parAd.get(a.id) ?? []).filter(dansPeriode)
    const ch = a.chiffres
    const dollars = ch?.dollars ?? 0
    const resultats = ch?.resultats ?? 0
    const impressions = somme(l, 'impressions')
    const v3 = somme(l, 'vues_3s')
    const tp = somme(l, 'thruplays')
    const lec = somme(l, 'lectures')
    const v = vue.get(a.id)
    const genre: Pub['genre'] = v?.genre || (v3 > 0 ? 'video' : '')
    const { concept, personne } = decouper(a.nom)
    const p: Pub = {
      id: a.id,
      nom: a.nom,
      concept,
      personne,
      etat: a.etat,
      genre,
      vignette: v?.vignette ?? null,
      texte: v?.texte ?? '',
      chiffres: ch,
      dollars,
      resultats,
      cout: resultats > 0 ? dollars / resultats : null,
      part: 0,
      rang: null,
      badge: 'tot',
      pourquoi: '',
      accroche: genre === 'video' && impressions > 0 ? v3 / impressions : null,
      tenue: genre === 'video' && v3 > 0 ? tp / v3 : null,
      appel: (ch?.clics_lien ?? 0) > 0 ? resultats / (ch?.clics_lien ?? 1) : null,
      notes: { accroche: null, tenue: null, appel: null },
      retention: genre === 'video' && lec > 0 ? [somme(l, 'p25'), somme(l, 'p50'), somme(l, 'p75'), somme(l, 'p95'), somme(l, 'p100')].map((x) => x / lec) : null,
    }
    const cle = (a.adset?.id ?? '') as string
    groupes.set(cle, [...(groupes.get(cle) ?? []), p])
  }

  // Les médianes des vidéos assez lues de la campagne, pour les pastilles Forte / Moyenne / Faible.
  const toutes = [...groupes.values()].flat()
  const mediane = (xs: number[]) => {
    const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b)
    return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null
  }
  const lues = toutes.filter((p) => p.genre === 'video' && (p.chiffres?.impressions ?? 0) >= 1000)
  const med = { accroche: mediane(lues.map((p) => p.accroche ?? NaN)), tenue: mediane(lues.map((p) => p.tenue ?? NaN)), appel: mediane(toutes.filter((p) => p.resultats >= SEUILS.minResultats).map((p) => p.appel ?? NaN)) }
  const noter = (x: number | null, m: number | null, assez: boolean): Note => (x == null || m == null || !assez ? null : x > m * (1 + SEUILS.pastille) ? 'forte' : x < m * (1 - SEUILS.pastille) ? 'faible' : 'moyenne')

  const sortie: AdSetCreatifs[] = []
  for (const [id, pubs] of groupes) {
    const dollars = pubs.reduce((s, p) => s + p.dollars, 0)
    const resultats = pubs.reduce((s, p) => s + p.resultats, 0)
    const moyen = resultats > 0 ? dollars / resultats : null
    const classees = pubs.filter((p) => p.resultats >= SEUILS.minResultats && p.cout != null).sort((a, b) => (a.cout ?? 0) - (b.cout ?? 0))
    classees.forEach((p, i) => (p.rang = i + 1))
    for (const p of pubs) {
      p.part = dollars > 0 ? p.dollars / dollars : 0
      const assez = (p.chiffres?.impressions ?? 0) >= 1000
      p.notes = { accroche: noter(p.accroche, med.accroche, assez), tenue: noter(p.tenue, med.tenue, assez), appel: noter(p.appel, med.appel, p.resultats >= SEUILS.minResultats) }
      const attendu = moyen ? p.dollars / moyen : 0
      // La tendance : les 7 derniers jours contre les 7 d'avant (coût par résultat, dans la devise du compte).
      const l = parAd.get(p.id) ?? []
      const fin = periode.jusqua
      const j7 = new Date(Date.parse(`${fin}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10)
      const j14 = new Date(Date.parse(`${fin}T00:00:00Z`) - 13 * 86400000).toISOString().slice(0, 10)
      const recent = l.filter((x) => x.jour >= j7)
      const avant = l.filter((x) => x.jour >= j14 && x.jour < j7)
      const coutDe = (xs: Jour[]) => {
        const r = somme(xs, 'resultats')
        return r > 0 ? somme(xs, 'depense') / r : null
      }
      const cR = coutDe(recent)
      const cA = coutDe(avant)
      const hausse = cR != null && cA != null && cA > 0 ? cR / cA - 1 : null
      const rRecent = somme(recent, 'resultats')
      const sureHausse = hausse != null && cA != null && ecartSur(rRecent, somme(recent, 'depense') / cA)
      const repetition = p.chiffres?.couverture ? (p.chiffres.impressions ?? 0) / p.chiffres.couverture : null
      const pct = (x: number) => `${Math.round(x * 100)} %`
      const usd = (x: number) => `${x.toFixed(2).replace('.', ',')} $`
      if (moyen && p.resultats === 0 && p.dollars >= 3 * moyen) {
        p.badge = 'couper'
        p.pourquoi = `${usd(p.dollars)} dépensés sans résultat, soit ${(p.dollars / moyen).toFixed(1).replace('.', ',')} fois le coût moyen.`
      } else if (p.resultats < SEUILS.minResultats) {
        p.badge = 'tot'
        p.pourquoi = p.resultats ? `${p.resultats} résultat${p.resultats > 1 ? 's' : ''} sur les ${SEUILS.minResultats} qu’il faut.` : moyen ? `Aucun résultat pour ${usd(p.dollars)}, soit ${(p.dollars / moyen).toFixed(1).replace('.', ',')} fois le coût moyen. À couper à 3 fois.` : 'Aucun résultat pour l’instant.'
      } else if (moyen && p.cout! > moyen * (1 + SEUILS.couper) && ecartSur(p.resultats, attendu)) {
        p.badge = 'couper'
        p.pourquoi = `${usd(p.cout!)} par résultat, ${pct(p.cout! / moyen - 1)} au-dessus de la moyenne de l’ad set (${usd(moyen)}), écart sûr.`
      } else if (hausse != null && hausse >= SEUILS.hausse && repetition != null && repetition > SEUILS.fatigue) {
        p.badge = 'fatigue'
        p.pourquoi = `Répétition ${repetition.toFixed(2).replace('.', ',')} ; 7 derniers jours : coût en hausse de ${pct(hausse)}.`
      } else if (hausse != null && hausse >= SEUILS.hausse && sureHausse) {
        p.badge = 'baisse'
        p.pourquoi = `7 derniers jours : coût par résultat en hausse de ${pct(hausse)} par rapport aux 7 d’avant, écart sûr.`
      } else if (moyen && p.cout! <= moyen * (1 - SEUILS.gagnant) && ecartSur(p.resultats, attendu)) {
        p.badge = 'gagnant'
        p.pourquoi = `${usd(p.cout!)} par résultat, ${pct(1 - p.cout! / moyen)} sous la moyenne de l’ad set, écart sûr.`
      } else if (moyen && p.cout! < moyen && p.part < SEUILS.volume) {
        p.badge = 'pousser'
        p.pourquoi = `${usd(p.cout!)} par résultat contre ${usd(moyen)} en moyenne, avec ${pct(p.part)} du budget de l’ad set${ecartSur(p.resultats, attendu) ? '' : ' ; écart pas encore sûr'}.`
      } else if (moyen && p.part >= SEUILS.volume && Math.abs(p.cout! / moyen - 1) <= SEUILS.volumeEcart) {
        p.badge = 'volume'
        p.pourquoi = `${pct(p.part)} du budget de l’ad set, au coût moyen (${usd(p.cout!)}).${repetition ? ` Répétition ${repetition.toFixed(2).replace('.', ',')}.` : ''}`
      } else {
        p.badge = moyen && p.cout! < moyen ? 'pousser' : 'volume'
        p.pourquoi = `${usd(p.cout!)} par résultat, contre ${moyen ? usd(moyen) : '—'} en moyenne dans l’ad set.`
      }
    }
    const v3 = pubs.filter((p) => p.genre === 'video')
    const imp = v3.reduce((s, p) => s + (p.chiffres?.impressions ?? 0), 0)
    const vues3 = v3.reduce((s, p) => s + (p.accroche ?? 0) * (p.chiffres?.impressions ?? 0), 0)
    sortie.push({ id, nom: nomAdset.get(id) ?? 'Ad set', pubs: pubs.sort((a, b) => (a.rang ?? 999) - (b.rang ?? 999) || b.dollars - a.dollars), dollars, resultats, cout: moyen, accroche: imp > 0 ? vues3 / imp : null })
  }
  return sortie.sort((a, b) => b.dollars - a.dollars)
}

// Comparer par nommage (CONCEPT - PERSONNE) sur toute la campagne.
export function comparerParNom(adsets: AdSetCreatifs[], cle: 'concept' | 'personne') {
  const m = new Map<string, { dollars: number; resultats: number; pubs: number; adsets: Set<string> }>()
  for (const s of adsets)
    for (const p of s.pubs) {
      const k = p[cle] || '—'
      const x = m.get(k) ?? { dollars: 0, resultats: 0, pubs: 0, adsets: new Set<string>() }
      x.dollars += p.dollars
      x.resultats += p.resultats
      x.pubs += 1
      x.adsets.add(s.id)
      m.set(k, x)
    }
  return [...m.entries()].map(([nom, x]) => ({ nom, ...x, adsets: x.adsets.size, cout: x.resultats ? x.dollars / x.resultats : null })).sort((a, b) => b.dollars - a.dollars)
}
