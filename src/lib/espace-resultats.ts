// « Vos résultats » en onglets (maquette validée le 24/12/2026) : à côté des objectifs, un onglet par plateforme avec toutes
// les campagnes lancées du budget : personnes touchées sans doublon, impressions, vidéos vues, interactions. En chiffres de
// campagne, jamais de dollars. Chaque chiffre ne sort que si l'indicateur qui le porte est montré au client : la base ne rend
// pas une mesure cachée.
import { couvertureDesCampagnes } from './couverture-meta'
import { couvertureTiktokDesCampagnes } from './couverture-tiktok'
import type { CampagneClient, MesAds } from './espace-client'
import { nombre } from './format'

export type TuileResultat = { label: string; valeur: string; note?: string; suite?: string }
export type OngletResultats = { cle: string; nom: string; chiffres: TuileResultat[] }

// Une mesure de la campagne, telle que la base la rend ; rien si elle est cachée ou absente.
const lire = (c: CampagneClient, cle: string): number | undefined => {
  const v = c.mesures?.[cle]
  if (v === null || v === undefined) return undefined
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}
const montree = (cs: CampagneClient[], cle: string) => cs.some((c) => lire(c, cle) !== undefined)
const somme = (cs: CampagneClient[], cle: string) => cs.reduce((s, c) => s + (lire(c, cle) ?? 0), 0)
const campagnes = (n: number) => `${n} campagne${n > 1 ? 's' : ''}`

// Une part d'un total : la mesure, puis ses mots au singulier et au pluriel.
type Part = [cle: string, un: string, plusieurs: string]
const INTERACTIONS_META: Part[] = [['reactions', 'réaction', 'réactions'], ['commentaires', 'commentaire', 'commentaires'], ['partages', 'partage', 'partages']]
// Les « J’aime » de TikTok arrivent dans les réactions (migration 20261223120000).
const INTERACTIONS_TIKTOK: Part[] = [['reactions', 'J’aime', 'J’aime'], ['commentaires', 'commentaire', 'commentaires'], ['partages', 'partage', 'partages']]
const COMPTE_TIKTOK: Part[] = [['abonnes', 'abonné', 'abonnés'], ['visites_profil', 'visite du profil', 'visites du profil']]

// Le total des parts montrées, et leur détail (« 7 712 réactions, 379 commentaires »), sans les parts à zéro.
function parts(cs: CampagneClient[], liste: Part[]) {
  const montrees = liste.filter(([cle]) => montree(cs, cle)).map(([cle, un, plusieurs]) => ({ n: somme(cs, cle), un, plusieurs }))
  return {
    total: montrees.reduce((s, p) => s + p.n, 0),
    detail: montrees
      .filter((p) => p.n > 0)
      .map((p) => `${nombre(p.n)} ${p.n > 1 ? p.plusieurs : p.un}`)
      .join(', '),
  }
}

type Plateforme = { cle: string; nom: string; video: string; noteVideo: string; interactions: Part[]; compte: Part[] }
const META: Plateforme = { cle: 'meta', nom: 'Meta', video: 'thruplays', noteVideo: 'Au moins 15 secondes', interactions: INTERACTIONS_META, compte: [] }
const TIKTOK: Plateforme = { cle: 'tiktok', nom: 'TikTok', video: 'vues_6s', noteVideo: 'Au moins 6 secondes', interactions: INTERACTIONS_TIKTOK, compte: COMPTE_TIKTOK }

function onglet(p: Plateforme, cs: CampagneClient[], sansDoublon: number | null): OngletResultats | null {
  if (cs.length === 0) return null
  const chiffres: TuileResultat[] = []
  // Une personne touchée par deux campagnes ne compte qu'une fois : la couverture sans doublon, lue chez la plateforme. Une
  // seule campagne : la sienne. Sinon pas de tuile, plutôt qu'une somme qui compterait deux fois les mêmes personnes.
  if (montree(cs, 'couverture')) {
    const personnes = cs.length === 1 ? somme(cs, 'couverture') : (sansDoublon ?? 0)
    if (personnes > 0) chiffres.push({ label: 'Personnes touchées', valeur: nombre(personnes), note: cs.length > 1 ? `${campagnes(cs.length)}, sans doublon` : campagnes(1) })
  }
  const impressions = somme(cs, 'impressions')
  if (impressions > 0) chiffres.push({ label: 'Impressions', valeur: nombre(impressions), note: campagnes(cs.length) })
  const vues = somme(cs, p.video)
  if (vues > 0) chiffres.push({ label: 'Vidéos vues', valeur: nombre(vues), note: p.noteVideo })
  const interactions = parts(cs, p.interactions)
  if (interactions.total > 0) {
    const compte = parts(cs, p.compte)
    chiffres.push({ label: 'Interactions', valeur: nombre(interactions.total), note: interactions.detail, ...(compte.detail ? { suite: compte.detail } : {}) })
  }
  return chiffres.length ? { cle: p.cle, nom: p.nom, chiffres } : null
}

// Les onglets Meta et TikTok d'un budget : ses campagnes lancées et suivies sur la plateforme. À appeler au moment de la
// demande : les personnes touchées sans doublon se lisent chez Meta et chez TikTok (gardées une heure).
export async function ongletsDesPlateformes(ads: MesAds, budget: { id: string }): Promise<OngletResultats[]> {
  const lancees = ads.campagnes.filter((c) => c.budget_id === budget.id && c.etat !== 'alancer' && c.mesures)
  const metas = lancees.filter((c) => c.plateforme === 'Meta')
  const tiktoks = lancees.filter((c) => c.plateforme === 'TikTok')
  const [meta, tiktok] = await Promise.all([
    metas.length > 1 && montree(metas, 'couverture') ? couvertureDesCampagnes(metas.map((c) => c.id)) : null,
    tiktoks.length > 1 && montree(tiktoks, 'couverture') ? couvertureTiktokDesCampagnes(tiktoks.map((c) => c.id)) : null,
  ])
  return [onglet(META, metas, meta?.couverture ?? null), onglet(TIKTOK, tiktoks, tiktok?.couverture ?? null)].filter((o): o is OngletResultats => o !== null)
}
