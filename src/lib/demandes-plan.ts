import { partiesObjectif } from './ads'
import { da } from './format'

// Les demandes d'une agence sur un plan média accepté, et l'historique détaillé du plan.
// C'est toujours moi qui décide. Une pause ou un arrêt se demande avec un justificatif, obligatoire.

export type QuoiChangement = 'budget' | 'zone' | 'lien' | 'creatif' | 'pause' | 'arret'
// Ce qu'une agence peut demander de changer. Les dates n'y sont pas : une fois la campagne lancée, elles ne changent plus.
export const CHANGEMENTS: [QuoiChangement | 'ajout', string][] = [
  ['budget', 'Budget'],
  ['zone', 'Zone'],
  ['lien', 'Lien de destination'],
  ['creatif', 'Créatif'],
  ['pause', 'Mettre en pause'],
  ['arret', 'Arrêter la campagne'],
  ['ajout', 'Ajouter une campagne'],
]
export type Changement = { campagne_id: string; quoi: QuoiChangement; avant: string | number | null; apres: string | number | null }
export type DemandePlan = {
  id: string
  etat: 'envoyee' | 'acceptee' | 'refusee'
  changements: Changement[]
  justificatif: string
  message: string
  motif: string
  repondu_le: string | null
  le: string
}
export type LigneHistorique = { id: string; qui: 'ahmad' | 'agence'; quoi: string; avant: string | null; apres: string | null; note: string; le: string; prive?: boolean; attente?: boolean }

const QUOI: QuoiChangement[] = ['budget', 'zone', 'lien', 'creatif', 'pause', 'arret']
const chaine = (v: unknown, max = 600) => (typeof v === 'string' ? v.slice(0, max) : '')

// Une demande lue dans la base : chaque valeur reprend son type.
export function typerDemande(d: unknown): DemandePlan {
  const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>
  const valeur = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' ? v.slice(0, 600) : null)
  return {
    id: chaine(o.id, 40),
    etat: o.etat === 'acceptee' || o.etat === 'refusee' ? o.etat : 'envoyee',
    changements: (Array.isArray(o.changements) ? o.changements.slice(0, 20) : []).flatMap((c) => {
      const x = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>
      const quoi = QUOI.find((q) => q === x.quoi)
      return quoi ? [{ campagne_id: chaine(x.campagne_id, 40), quoi, avant: valeur(x.avant), apres: valeur(x.apres) }] : []
    }),
    justificatif: chaine(o.justificatif),
    message: chaine(o.message),
    motif: chaine(o.motif),
    repondu_le: typeof o.repondu_le === 'string' ? o.repondu_le : null,
    le: chaine(o.le, 40),
  }
}

// Le nom court d'une campagne dans l'historique : son objectif (« Prospects »), avec son numéro si deux campagnes ont le même.
export function etiquette(c: { objectif: string; ordre: number }, toutes: { objectif: string }[]) {
  const nom = partiesObjectif(c.objectif).campagne || c.objectif
  return toutes.filter((x) => (partiesObjectif(x.objectif).campagne || x.objectif) === nom).length > 1 ? `${nom} (${c.ordre})` : nom
}

// « budget de Prospects », « mettre en pause Prospects »…
export const libelleChangement = (quoi: QuoiChangement, campagne: string) =>
  ({
    budget: `budget de ${campagne}`,
    zone: `zone de ${campagne}`,
    lien: `lien de destination de ${campagne}`,
    creatif: `créatif de ${campagne}`,
    pause: `mettre en pause ${campagne}`,
    arret: `arrêter ${campagne}`,
  })[quoi]

// Une valeur d'historique : un montant en dinars, ou un texte.
export const valeurLue = (v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'number' ? da(v) : /^\d+$/.test(v) ? da(Number(v)) : v)
