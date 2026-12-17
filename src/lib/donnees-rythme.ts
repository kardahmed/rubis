import { calculDe, margeUsd, nomBudget } from './budgets'
import { aujourdhui } from './calculs'
import { calculerRythme, type Rythme } from './rythme'
import type { Budget } from './types'

// Rythme des budgets (ligne 6) : chaque budget ouvert, son client, ce qu'il a dépensé et où il va.
// « db » : la session (ses règles de lecture suffisent), ou le client d'administration avec « moi » (le point du matin par e-mail).

type Lecteur = { from: (t: string) => any; rpc: (f: string, p: Record<string, unknown>) => any } // eslint-disable-line @typescript-eslint/no-explicit-any
export type LigneRythme = { id: string; client_id: string; client: string; bc: string; budget: number; depense: number; r: Rythme }
export type Rythmes = { lignes: LigneRythme[]; seuil: number }

const RANG = { depasse: 0, bientot: 1, fini: 2, rythme: 3, arret: 4 }

export async function lireRythmes(db: Lecteur, moi?: string, jour = aujourdhui()): Promise<Rythmes> {
  const filtre = <Q extends { eq: (c: string, v: string) => Q }>(q: Q) => (moi ? q.eq('user_id', moi) : q)
  const [budgets, profil, lus] = await Promise.all([
    filtre(db.from('budgets').select('id,client_id,genre,numero,budget,commission_pct,part_pct,taux,transaction_pct,clients(nom),factures!budgets_facture_id_fkey(numero)').eq('etat', 'ouvert')),
    filtre(db.from('profil').select('alerte_budget_jours')).maybeSingle(),
    db.rpc('rythme_budgets', moi ? { p_jour: jour, p_user: moi } : { p_jour: jour }),
  ])
  // Tant que la base n'a pas la fonction ou le réglage, le bloc reste vide plutôt que de casser la page.
  const seuil = Number(profil.data?.alerte_budget_jours) || 7
  if (budgets.error || lus.error) return { lignes: [], seuil }
  type Lu = { budget_id: string; depense: number; sept: number; jours: [string, number][] }
  const parBudget = new Map(((lus.data ?? []) as Lu[]).map((l) => [l.budget_id, l]))
  type Brut = Pick<Budget, 'id' | 'client_id' | 'genre' | 'numero' | 'budget' | 'commission_pct' | 'part_pct' | 'taux' | 'transaction_pct'> & { clients: { nom: string } | null; factures: { numero: string | null } | null }
  const lignes = ((budgets.data ?? []) as Brut[]).map((b) => {
    const lu = parBudget.get(b.id)
    const dollars = calculDe(b).dollars
    const depense = Math.round(Number(lu?.depense ?? 0) * 100) / 100
    const jours = (lu?.jours ?? []).map(([j, d]) => [j, Number(d)] as [string, number])
    return { id: b.id, client_id: b.client_id, client: b.clients?.nom ?? '', bc: nomBudget({ genre: b.genre, numero: b.numero, facture_numero: b.factures?.numero ?? null }), budget: dollars, depense, r: calculerRythme(dollars, depense, Number(lu?.sept ?? 0), jours, jour, seuil, margeUsd(b.budget, dollars)) }
  })
  return { lignes: lignes.sort((a, b) => RANG[a.r.etat] - RANG[b.r.etat] || (a.r.dans ?? 9999) - (b.r.dans ?? 9999) || a.client.localeCompare(b.client, 'fr')), seuil }
}
