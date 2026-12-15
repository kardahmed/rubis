// Filtres de la page Devis (maquette validée le 15/12/2026) : client ou groupe, période, état, activité, service.
import { activiteDuCode } from './codes-services'
import { aujourdhui } from './calculs'
import { lireProfil, listerClients, listerDevis, listerGroupes, listerServices } from './donnees'
import { paramsPeriode, periodeDe } from './periodes'
import { createClient } from './supabase/server'

export type ParamsDevis = { q?: string; client?: string; etat?: string; activite?: string; service?: string; periode?: string; du?: string; au?: string }

export async function lireDevisFiltres(p: ParamsDevis) {
  const jour = aujourdhui()
  const supabase = await createClient()
  const [tous, clients, groupes, profil, services, lignes] = await Promise.all([
    listerDevis(),
    listerClients(),
    listerGroupes(),
    lireProfil(),
    listerServices(),
    supabase.from('devis_lignes').select('devis_id,service_id').not('service_id', 'is', null),
  ])
  const code = new Map(services.map((s) => [s.id, s.code]))
  const servicesDe = new Map<string, Set<string>>()
  for (const l of (lignes.data ?? []) as { devis_id: string; service_id: string }[]) {
    if (!servicesDe.has(l.devis_id)) servicesDe.set(l.devis_id, new Set())
    servicesDe.get(l.devis_id)!.add(l.service_id)
  }
  const activitesDe = (id: string) => [...new Set([...(servicesDe.get(id) ?? [])].map((s) => activiteDuCode(code.get(s))).filter(Boolean))].sort()
  const periode = periodeDe(p.periode ?? '', p.du, p.au, jour)
  const groupeDe = new Map(clients.map((c) => [c.id, c.groupe_id]))
  const client = p.client ?? ''
  const mot = (p.q ?? '').trim().toLowerCase()
  const avec = tous.map((d) => ({ ...d, activites: activitesDe(d.id) }))
  const liste = avec
    .filter((d) => !client || (client.startsWith('g:') ? groupeDe.get(d.client_id) === client.slice(2) : d.client_id === client))
    .filter((d) => !periode.depuis || (d.date >= periode.depuis && d.date <= periode.jusqua))
    .filter((d) => !p.etat || d.statut === p.etat)
    .filter((d) => !p.activite || d.activites.includes(p.activite))
    .filter((d) => !p.service || servicesDe.get(d.id)?.has(p.service))
    .filter((d) => !mot || d.numero.toLowerCase().includes(mot) || d.client_nom.toLowerCase().includes(mot))
  const somme = (l: { total: number }[]) => l.reduce((s, d) => s + d.total, 0)
  const acceptes = liste.filter((d) => d.statut === 'accepte')
  const attente = liste.filter((d) => d.statut === 'envoye' || d.statut === 'negociation')
  const refuses = liste.filter((d) => d.statut === 'refuse')
  const totaux = { total: somme(liste), nb: liste.length, acceptes: somme(acceptes), nbAcceptes: acceptes.length, attente: somme(attente), nbAttente: attente.length, refuses: somme(refuses), nbRefuses: refuses.length }
  const adresse = (o: Partial<Record<'q' | 'client' | 'etat' | 'activite' | 'service', string>> = {}, chemin = '/devis') => {
    const u = new URLSearchParams()
    const v = { q: p.q ?? '', client, etat: p.etat ?? '', activite: p.activite ?? '', service: p.service ?? '', ...o }
    for (const [k, x] of Object.entries(v)) if (x) u.set(k, x)
    for (const [k, x] of paramsPeriode(periode)) u.set(k, x)
    const s = u.toString()
    return s ? `${chemin}?${s}` : chemin
  }
  return { jour, tous: avec, liste, totaux, periode, clients, groupes, services, activitesCarte: profil.activites, adresse, client }
}
