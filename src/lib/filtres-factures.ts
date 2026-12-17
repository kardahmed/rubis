// Filtres de la page Factures (maquette validée le 15/12/2026) : client ou groupe, période, état, activité, paiement.
import { aujourdhui, etatFacture } from './calculs'
import { lireProfil, listerClients, listerFactures, listerGroupes } from './donnees'
import { paramsPeriode, periodeDe } from './periodes'
import { createClient } from './supabase/server'

export type ParamsFactures = { q?: string; client?: string; etat?: string; activite?: string; mode?: string; periode?: string; du?: string; au?: string; tout?: string }
export const MODES: [string, string][] = [
  ['virement', 'Virement'],
  ['cheque', 'Chèque'],
  ['especes', 'Espèces'],
]

// « fiche » : la fiche d'un client (onglet Factures, 17/12/2026) : ses documents seuls, et les liens restent sur sa fiche.
export async function lireFacturesFiltrees(p: ParamsFactures, fiche = '') {
  const jour = aujourdhui()
  const supabase = await createClient()
  const [brutes, clients, groupes, profil, lignes, rattachees] = await Promise.all([
    listerFactures({ brouillons: true }),
    listerClients(),
    listerGroupes(),
    lireProfil(),
    supabase.from('facture_lignes').select('facture_id,description').like('description', 'Code activité%'),
    supabase.from('factures').select('id,exercice').not('exercice', 'is', null),
  ])
  // Les activités de chaque facture, lues sur ses lignes « Code activité 020306 ».
  const activites = new Map<string, Set<string>>()
  for (const l of (lignes.data ?? []) as { facture_id: string; description: string }[]) {
    const code = l.description.replace(/\D/g, '').slice(0, 6)
    if (!activites.has(l.facture_id)) activites.set(l.facture_id, new Set())
    activites.get(l.facture_id)!.add(code)
  }
  // Une facture rattachée à une autre année compte au 31 décembre de cette année-là (14/12/2026).
  const exercices = new Map(((rattachees.data ?? []) as { id: string; exercice: number }[]).map((f) => [f.id, f.exercice]))
  const dateCompte = (f: { id: string; date: string }) => (exercices.has(f.id) && String(exercices.get(f.id)) !== f.date.slice(0, 4) ? `${exercices.get(f.id)}-12-31` : f.date)

  const periode = periodeDe(p.periode ?? '', p.du, p.au, jour)
  const groupeDe = new Map(clients.map((c) => [c.id, c.groupe_id]))
  const client = fiche || (p.client ?? '')
  const mot = (p.q ?? '').trim().toLowerCase()
  const toutes = (fiche ? brutes.filter((f) => f.client_id === fiche) : brutes).map((f) => ({ ...f, ...etatFacture(f, jour), activites: [...(activites.get(f.id) ?? [])] }))
  const filtrees = toutes
    .filter((f) => !client || (client.startsWith('g:') ? groupeDe.get(f.client_id) === client.slice(2) : f.client_id === client))
    .filter((f) => !periode.depuis || (dateCompte(f) >= periode.depuis && dateCompte(f) <= periode.jusqua))
    .filter((f) => !p.etat || f.etat === p.etat)
    .filter((f) => !p.activite || f.activites.includes(p.activite))
    .filter((f) => !p.mode || f.mode_paiement === p.mode)
    .filter((f) => !mot || (f.numero ?? 'brouillon').toLowerCase().includes(mot) || f.client_nom.toLowerCase().includes(mot))
  // Les brouillons d'abord : ils attendent d'être validés ; ils ne comptent dans aucun total.
  const liste = [...filtrees.filter((f) => f.etat === 'brouillon'), ...filtrees.filter((f) => f.etat !== 'brouillon')]
  const comptees = filtrees.filter((f) => f.etat !== 'brouillon')
  const totaux = {
    facture: comptees.reduce((s, f) => s + f.total, 0),
    encaisse: comptees.reduce((s, f) => s + f.paye, 0),
    reste: comptees.reduce((s, f) => s + f.reste, 0),
    retard: comptees.filter((f) => f.etat === 'retard').reduce((s, f) => s + f.reste, 0),
    nb: comptees.length,
    nbOuvertes: comptees.filter((f) => f.reste > 0).length,
    nbRetard: comptees.filter((f) => f.etat === 'retard').length,
  }
  // L'adresse de la page avec ces filtres, en changeant ou retirant certains.
  // Sur la fiche, la page devient la fiche du client et son onglet ; le client y est déjà. Les exports gardent le client.
  const adresse = (o: Partial<Record<'q' | 'client' | 'etat' | 'activite' | 'mode', string>> = {}, chemin = '/factures') => {
    const u = new URLSearchParams()
    const surFiche = !!fiche && chemin === '/factures'
    if (surFiche) u.set('onglet', 'factures')
    const v = { q: p.q ?? '', client, etat: p.etat ?? '', activite: p.activite ?? '', mode: p.mode ?? '', ...o }
    for (const [k, x] of Object.entries(v)) if (x && !(surFiche && k === 'client')) u.set(k, x)
    for (const [k, x] of paramsPeriode(periode)) u.set(k, x)
    const s = u.toString()
    const vers = surFiche ? `/clients/${fiche}` : chemin
    return s ? `${vers}?${s}` : vers
  }
  return { jour, liste, toutes, totaux, periode, clients, groupes, activitesCarte: profil.activites, adresse, client }
}
