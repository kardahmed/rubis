// Les campagnes de Meta d'un client de la LLC (demande d'Ahmad du 30/12/2026) : attribuées depuis n'importe quel compte pub,
// une campagne n'appartient qu'à un seul client (auto-entreprise ou LLC). Seulement les campagnes de 2026.
import { nomBudget } from './budgets'
import { listerToutesCampagnes } from './donnees'
import { lireRattachees } from './donnees-buying'
import { lireCampagnesMetaParIds, type CampagneMeta } from './donnees-campagnes-meta'
import { createClient } from './supabase/server'

export const DEPUIS_LLC = '2026-01-01'
const dateUtile = (instant: string | null) => (instant && instant >= '2004-01-01' ? instant : null)
// Sa date : son début chez Meta, sinon sa création.
export const dateCampagne = (c: { debut: string | null; cree_le: string | null }) => (dateUtile(c.debut) ?? c.cree_le ?? '').slice(0, 10)

type Attribution = { meta_campagne_id: string; client_id: string; llc_clients: { nom: string } | { nom: string }[] | null }
async function lireAttributions(): Promise<Map<string, { client_id: string; client_nom: string }>> {
  const supabase = await createClient()
  const lues: Attribution[] = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supabase.from('llc_meta_campagnes').select('meta_campagne_id,client_id,llc_clients(nom)').order('meta_campagne_id').range(de, de + 999)
    if (error) return new Map()
    const page = (data ?? []) as unknown as Attribution[]
    lues.push(...page)
    if (page.length < 1000) break
  }
  return new Map(lues.map((x) => [x.meta_campagne_id, { client_id: x.client_id, client_nom: (Array.isArray(x.llc_clients) ? x.llc_clients[0]?.nom : x.llc_clients?.nom) ?? '' }]))
}

// Ses campagnes, avec leur dépense depuis leur création ; la plus récente d'abord.
export async function listerCampagnesClientLlc(clientId: string): Promise<CampagneMeta[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_meta_campagnes').select('meta_campagne_id').eq('client_id', clientId)
  if (error) return []
  const campagnes = await lireCampagnesMetaParIds(((data ?? []) as { meta_campagne_id: string }[]).map((x) => x.meta_campagne_id))
  return campagnes.sort((a, b) => dateCampagne(b).localeCompare(dateCampagne(a)) || a.nom.localeCompare(b.nom, 'fr'))
}

export type ChoixCampagneLlc = { id: string; nom: string; compte: string; date: string; chez: string; bloquee: boolean; coche: boolean }

// Les campagnes de 2026 de tous les comptes pub lus, à cocher pour ce client : les siennes cochées, et chez qui sont les autres.
// Celle d'un bon de commande de l'auto-entreprise ne se déplace pas d'ici : elle a un plan, un budget et un nom Rubis.
export async function listerChoixCampagnesLlc(clientId: string): Promise<ChoixCampagneLlc[]> {
  const supabase = await createClient()
  const { data: comptes, error } = await supabase.from('meta_comptes').select('id,nom').eq('lu', true)
  if (error) throw new Error(`Lecture des comptes pub de Meta : ${error.message}`)
  const nomCompte = new Map(((comptes ?? []) as { id: string; nom: string }[]).map((c) => [c.id, c.nom]))
  if (nomCompte.size === 0) return []
  const lues: { id: string; compte_id: string; nom: string; debut: string | null; cree_le: string | null }[] = []
  for (let de = 0; ; de += 1000) {
    const { data, error: e } = await supabase.from('meta_campagnes').select('id,compte_id,nom,debut,cree_le').in('compte_id', [...nomCompte.keys()]).order('id').range(de, de + 999)
    if (e) throw new Error(`Lecture des campagnes de Meta : ${e.message}`)
    const page = (data ?? []) as typeof lues
    lues.push(...page)
    if (page.length < 1000) break
  }
  const [plans, rattachees, internes, llc] = await Promise.all([
    listerToutesCampagnes(),
    lireRattachees(),
    supabase.from('meta_internes').select('meta_campagne_id').then((r) => new Set(((r.data ?? []) as { meta_campagne_id: string }[]).map((x) => x.meta_campagne_id))),
    lireAttributions(),
  ])
  const planDe = new Map(plans.filter((p) => p.meta_campagne_id).map((p) => [p.meta_campagne_id as string, `${p.client_nom}, ${nomBudget(p.budget)}`]))
  return lues
    .filter((c) => dateCampagne(c) >= DEPUIS_LLC)
    .map((c) => {
      const plan = planDe.get(c.id)
      const a = llc.get(c.id)
      const chez = plan ?? (a ? (a.client_id === clientId ? '' : `LLC, ${a.client_nom}`) : (rattachees.get(c.id)?.client_nom ?? (internes.has(c.id) ? 'À moi (interne)' : '')))
      return { id: c.id, nom: c.nom, compte: nomCompte.get(c.compte_id) ?? '', date: dateCampagne(c), chez, bloquee: Boolean(plan), coche: a?.client_id === clientId }
    })
    .sort((a, b) => Number(b.coche) - Number(a.coche) || b.date.localeCompare(a.date) || a.nom.localeCompare(b.nom, 'fr'))
}

// La dépense d'une campagne en dollars (31/12/2026) : celle du compte s'il est en dollars, sinon sa conversion (null si inconnue).
export const dollarsCampagneLlc = (c: CampagneMeta): number | null => (c.totaux ? (c.compte.devise === 'USD' ? c.totaux.depense : c.totaux.dollars) : 0)
