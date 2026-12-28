import type { Chiffre } from '@/components/ui'
import { dateFr } from './calculs'
import { da, nombre } from './format'
import { lireTexte, vueAnalyse, type TexteAnalyse } from './rapport-analyse-base'
import { lireSocietesRapport } from './societes-rapport'
import { createClient } from './supabase/server'
import { clientVu } from './vue-client'

// La recommandation de sa dernière analyse validée, sur sa page Ads, avec « Demander ce budget » (proposition validée par
// Ahmad le 27/12/2026) : le budget à tester et les résultats attendus. Rien sans analyse validée qui propose un test.

export type Recommandation = {
  analyse: string
  societe: { id: string; nom: string }
  valideLe: string
  texte: TexteAnalyse
}

type Lue = { id: string; client_id: string; nom: string; valide_le: string; texte: unknown }

// « societe » : la société choisie sur la page (rien : toutes celles de son groupe, la plus récente analyse).
// « societes » : celles de son espace, pour la vue client de ma fiche (ma session lit mes analyses).
export async function lireRecommandation(societe: string | null, societes: { id: string; nom: string }[]): Promise<Recommandation | null> {
  let lues: Lue[]
  if (clientVu()) {
    const ids = societe ? [societe] : societes.map((s) => s.id)
    if (ids.length === 0) return null
    const supabase = await createClient()
    const { data, error } = await supabase.from('rapport_analyses').select('id, client_id, valide_le, texte').in('client_id', ids).not('texte', 'is', null).order('valide_le', { ascending: false }).limit(1)
    if (error) return null
    lues = ((data ?? []) as Omit<Lue, 'nom'>[]).map((a) => ({ ...a, nom: societes.find((s) => s.id === a.client_id)?.nom ?? '' }))
  } else {
    lues = (await lireSocietesRapport(societe, null)).flatMap((s) => (s.analyse?.texte ? [{ id: s.analyse.id, client_id: s.id, nom: s.nom, valide_le: s.analyse.valide_le, texte: s.analyse.texte }] : []))
  }
  const a = lues.sort((x, y) => String(y.valide_le).localeCompare(String(x.valide_le)))[0]
  if (!a) return null
  const texte = lireTexte(a.texte)
  if (texte.test.length === 0) return null
  return { analyse: a.id, societe: { id: a.client_id, nom: a.nom }, valideLe: String(a.valide_le).slice(0, 10), texte }
}

// « Les personnes qui ont regardé vos vidéos » devient « les personnes… » dans une phrase ; un nom propre reste tel quel.
const DEBUTS = /^(Les|La|Le|L['’]|Un|Une|Des|Vos|Votre|Ceux|Celles|Personnes|Hommes|Femmes|Jeunes|Parents|Clients)\b/
const dansLaPhrase = (nom: string) => (DEBUTS.test(nom) ? nom.charAt(0).toLowerCase() + nom.slice(1) : nom)

export type VueRecommandation = { phrase: string; chiffres: Chiffre[]; total: number }

// La carte : « Tester 2 nouvelles audiences : … », le budget proposé et les résultats attendus (maquette validée).
export function vueRecommandation(r: Recommandation): VueRecommandation {
  const v = vueAnalyse(r.texte)
  const noms = v.audiences.map((a) => dansLaPhrase(a.nom.trim()))
  const phrase = noms.length === 1 ? `Tester une nouvelle audience : ${noms[0]}.` : `Tester ${noms.length} nouvelles audiences : ${noms.slice(0, -1).join(', ')}, et ${noms[noms.length - 1]}.`
  const memes = v.audiences.length > 1 && v.audiences.every((a) => a.budget === v.audiences[0].budget)
  const chiffres: Chiffre[] = [{ label: 'Budget proposé', valeur: da(v.total), note: memes ? `${da(v.audiences[0].budget)} par audience` : (v.tuilesRecos[0]?.note ?? '') }]
  const attendus = v.tuilesRecos[1]
  if (attendus) chiffres.push({ label: attendus.label, valeur: attendus.valeur, note: attendus.note.replace(' : ', ', ') })
  return { phrase, chiffres, total: v.total }
}

// Repérer une demande déjà envoyée pour cette analyse.
export const marqueDemande = (r: Pick<Recommandation, 'valideLe'>) => `Recommandation : analyse du ${dateFr(r.valideLe)}`

// La demande envoyée à l'agence, comme une demande de campagne (« Mes demandes », ma file « À valider »).
export function texteDemandeBudget(r: Recommandation, groupe: boolean): string {
  const v = vueAnalyse(r.texte)
  const plateformes = [...new Set(v.audiences.map((a) => a.plateforme))]
  const audiences = v.audiences.map((a) => `${dansLaPhrase(a.nom.trim()).replace(/\s+/g, ' ')} (${a.plateforme}, ${da(a.budget)})`).join(' ; ')
  const lignes = [
    `Plateforme : ${plateformes.join(' et ')}`,
    `Budget souhaité : ${da(v.total)}`,
    groupe ? `Société : ${r.societe.nom}` : '',
    marqueDemande(r),
    `Audiences à tester : ${audiences.length > 700 ? `${audiences.slice(0, 699)}…` : audiences}`,
    v.totalAttendus !== null && r.texte.cout_moyen ? `Résultats attendus : environ ${nombre(v.totalAttendus)} ${r.texte.cout_moyen.resultats}` : '',
  ]
  return lignes.filter(Boolean).join('\n').replace(/\u202f/g, ' ').replace(/\u00a0/g, ' ')
}
