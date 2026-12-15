import { aujourdhui, dateFr } from '@/lib/calculs'
import { nomCategorie } from '@/lib/categories'
import { csv } from '@/lib/csv'
import { listerDevis, listerFactures } from '@/lib/donnees'
import { lireTresorerie } from '@/lib/donnees-tresorerie'
import { periodeDe } from '@/lib/periodes'
import { lignesTresorerie } from '@/lib/tresorerie'
import { utilisateur } from '@/lib/supabase/server'

// Les mouvements de la trésorerie, avec les mêmes filtres que la page, à ouvrir dans un tableur (15/12/2026).
export async function GET(requete: Request) {
  const { id: moi } = await utilisateur()
  if (!moi) return new Response('Connexion requise', { status: 401 })
  const q = new URL(requete.url).searchParams
  const g = (k: string) => q.get(k) ?? ''
  const periode = periodeDe(g('periode'), g('du'), g('au'), aujourdhui())
  const [t, factures, devis] = await Promise.all([lireTresorerie(), listerFactures({ brouillons: true }), listerDevis()])
  const mvt = new Map(t.mouvements.map((m) => [m.id, m]))
  const clientFacture = new Map(factures.map((x) => [x.id, x.client_id]))
  const clientDevis = new Map(devis.map((x) => [x.id, x.client_id]))
  const factureDuPaiement = new Map(t.paiements.map((p) => [p.id, p.facture_id]))
  const clientDe = (id: string) => {
    const m = mvt.get(id)
    if (m) return (m.facture_id && clientFacture.get(m.facture_id)) || (m.devis_id && clientDevis.get(m.devis_id)) || ''
    const fa = factureDuPaiement.get(id)
    return fa ? (clientFacture.get(fa) ?? '') : ''
  }
  const mot = g('q').trim().toLowerCase()
  const lignes = lignesTresorerie(t.comptes, t.mouvements, t.paiements, t.nomsBC)
    .filter((l) => !g('compte') || l.deId === g('compte') || l.versId === g('compte'))
    .filter((l) => !periode.depuis || (l.date >= periode.depuis && l.date <= periode.jusqua))
    .filter((l) => !g('type') || (g('type') === 'paiement' ? l.genre === 'paiement' : l.genre === g('type')))
    .filter((l) => !g('categorie') || (mvt.get(l.id)?.categorie ?? '') === g('categorie'))
    .filter((l) => !g('client') || clientDe(l.id) === g('client'))
    .filter((l) => !mot || [l.titre, l.detail, l.de, l.vers].some((x) => x.toLowerCase().includes(mot)))
  const sortie = [
    ['Mouvements', periode.depuis ? `Du ${dateFr(periode.depuis)} au ${dateFr(periode.jusqua)}` : 'Toutes les dates'],
    [],
    ['Date', 'Mouvement', 'Détail', 'De', 'Vers', 'Catégorie', 'Montant', 'Devise', 'Sens'],
    ...lignes.map((l) => {
      const c = mvt.get(l.id)?.categorie
      return [dateFr(l.date), l.titre, l.detail, l.de, l.vers, c ? nomCategorie(c) : '', l.montant, l.devise, l.sens === 'entree' ? 'Entrée' : l.sens === 'sortie' ? 'Sortie' : 'Passage']
    }),
  ]
  return new Response(csv(sortie), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="rubis-tresorerie.csv"', 'Cache-Control': 'private, no-store' },
  })
}
