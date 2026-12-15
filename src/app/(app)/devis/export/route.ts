import { dateFr } from '@/lib/calculs'
import { csv } from '@/lib/csv'
import { lireDevisFiltres } from '@/lib/filtres-devis'
import { utilisateur } from '@/lib/supabase/server'

const ETATS: Record<string, string> = { brouillon: 'Brouillon', envoye: 'Envoyé', negociation: 'En négociation', accepte: 'Accepté', refuse: 'Refusé' }

// Les devis de la page, avec les mêmes filtres, à ouvrir dans un tableur (15/12/2026).
export async function GET(requete: Request) {
  const { id: moi } = await utilisateur()
  if (!moi) return new Response('Connexion requise', { status: 401 })
  const q = new URL(requete.url).searchParams
  const g = (k: string) => q.get(k) ?? ''
  const { liste, totaux, periode } = await lireDevisFiltres({ q: g('q'), client: g('client'), etat: g('etat'), activite: g('activite'), service: g('service'), periode: g('periode'), du: g('du'), au: g('au') })
  const lignes = [
    ['Devis', periode.depuis ? `Du ${dateFr(periode.depuis)} au ${dateFr(periode.jusqua)}` : 'Toutes les dates'],
    [],
    ['Devis', 'Client', 'Date', 'Activités', 'Montant en DA', 'État'],
    ...liste.map((d) => [d.numero, d.client_nom, dateFr(d.date), d.activites.join(' + '), d.total, ETATS[d.statut] ?? d.statut]),
    [],
    ['Total', '', '', '', totaux.total],
  ]
  return new Response(csv(lignes), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="rubis-devis.csv"', 'Cache-Control': 'private, no-store' },
  })
}
