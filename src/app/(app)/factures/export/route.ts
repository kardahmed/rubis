import { dateFr } from '@/lib/calculs'
import { csv } from '@/lib/csv'
import { MODES } from '@/lib/modes'
import { lireFacturesFiltrees } from '@/lib/filtres-factures'
import { utilisateur } from '@/lib/supabase/server'

const ETATS: Record<string, string> = { brouillon: 'Brouillon', nonpayee: 'Non payée', partielle: 'Partielle', retard: 'En retard', payee: 'Payée', annulee: 'Annulée' }

// Les factures de la page, avec les mêmes filtres, à ouvrir dans un tableur (15/12/2026).
export async function GET(requete: Request) {
  const { id: moi } = await utilisateur()
  if (!moi) return new Response('Connexion requise', { status: 401 })
  const q = new URL(requete.url).searchParams
  const g = (k: string) => q.get(k) ?? ''
  const { liste, totaux, periode } = await lireFacturesFiltrees({ q: g('q'), client: g('client'), etat: g('etat'), activite: g('activite'), mode: g('mode'), periode: g('periode'), du: g('du'), au: g('au') })
  const lignes = [
    ['Factures', periode.depuis ? `Du ${dateFr(periode.depuis)} au ${dateFr(periode.jusqua)}` : 'Toutes les dates'],
    [],
    ['Facture', 'Client', 'Date', 'Échéance', 'Activités', 'Paiement', 'Montant en DA', 'Payé en DA', 'Reste en DA', 'État'],
    ...liste
      .filter((f) => f.etat !== 'brouillon')
      .map((f) => [f.numero ?? '', f.client_nom, dateFr(f.date), dateFr(f.echeance), f.activites.join(' + '), f.mode_paiement ? MODES[f.mode_paiement] : '', f.total, f.paye, f.reste, ETATS[f.etat] ?? f.etat]),
    [],
    ['Total', '', '', '', '', '', totaux.facture, totaux.encaisse, totaux.reste],
  ]
  return new Response(csv(lignes), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="rubis-factures${periode.depuis ? `-${periode.depuis}-${periode.jusqua}` : ''}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
