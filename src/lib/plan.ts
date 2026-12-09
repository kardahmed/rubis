// Le plan d'un devis (maquette validée le 05/12/2026) : une page à part, après le devis, pour les devis qui en ont besoin.
// Un titre, un sous-titre, une introduction, les étapes (date, titre, durée ou précision, détail, appel à l'action),
// et ce que le client prépare, un élément par ligne, avant une date.
import { estDate } from './calculs'

// `libelle` : le nom de cette étape seulement (vide : le nom commun du plan).
export type EtapePlan = { date: string | null; titre: string; precision: string; detail: string; appel: string; libelle?: string }
export type PlanDevis = {
  titre: string
  sous_titre: string
  intro: string
  // Le nom de chaque étape sur le PDF (« Reel 1 », « Reel 2 »…) ; vide : « Étape ».
  libelle: string
  etapes: EtapePlan[]
  preparer: string[]
  preparer_avant: string | null
}

export const PLAN_VIDE: PlanDevis = { titre: '', sous_titre: '', intro: '', libelle: '', etapes: [], preparer: [], preparer_avant: null }
export const ETAPE_VIDE: EtapePlan = { date: null, titre: '', precision: '', detail: '', appel: '' }

const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const jour = (v: unknown) => (typeof v === 'string' && estDate(v) ? v : null)

// Un plan lu en base ou saisi : seuls les champs connus, à leur longueur ; rien d'utile : pas de plan.
export function lirePlan(v: unknown): PlanDevis | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  const etapes = (Array.isArray(o.etapes) ? o.etapes : [])
    .slice(0, 12)
    .map((e): EtapePlan => {
      const x = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>
      const libelle = txt(x.libelle, 30)
      return { date: jour(x.date), titre: txt(x.titre, 80), precision: txt(x.precision, 40), detail: txt(x.detail, 400), appel: txt(x.appel, 160), ...(libelle ? { libelle } : {}) }
    })
    .filter((e) => e.titre || e.detail)
  const preparer = (Array.isArray(o.preparer) ? o.preparer : typeof o.preparer === 'string' ? o.preparer.split('\n') : [])
    .map((l) => txt(l, 160))
    .filter(Boolean)
    .slice(0, 12)
  const plan: PlanDevis = {
    titre: txt(o.titre, 120),
    sous_titre: txt(o.sous_titre, 200),
    intro: txt(o.intro, 800),
    libelle: txt(o.libelle, 30),
    etapes,
    preparer,
    preparer_avant: jour(o.preparer_avant),
  }
  return plan.titre || plan.intro || plan.etapes.length || plan.preparer.length ? plan : null
}

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const enDate = (iso: string) => new Date(`${iso}T12:00:00Z`)

// Pour la pastille d'une étape : le jour du mois et le jour de la semaine (« 10 », « jeu. »).
export const pastilleJour = (iso: string) => {
  const d = enDate(iso)
  return { jour: String(d.getUTCDate()), nom: JOURS[d.getUTCDay()] }
}
// « 9 décembre » ; « 1er mars ».
export const jourEtMois = (iso: string) => {
  const d = enDate(iso)
  const n = d.getUTCDate()
  return `${n === 1 ? '1er' : n} ${MOIS[d.getUTCMonth()]}`
}

// Le nom affiché de chaque étape : son propre nom, sinon le nom commun ; numéroté dans son groupe
// (« Reel 1 » à « Reel 5 », puis « Signalétique 1 » à « Signalétique 6 »).
export function nomsEtapes(etapes: Pick<EtapePlan, 'libelle'>[], commun: string): string[] {
  const vus = new Map<string, number>()
  return etapes.map((e) => {
    const nom = e.libelle?.trim() || commun.trim() || 'Étape'
    const n = (vus.get(nom) ?? 0) + 1
    vus.set(nom, n)
    return `${nom} ${n}`
  })
}
