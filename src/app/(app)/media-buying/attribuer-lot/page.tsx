import type { Metadata } from 'next'
import { AttribuerLot } from '@/components/AttribuerLot'
import { ChoixDates } from '@/components/ChoixDates'
import { Entete } from '@/components/ui'
import { clesDuNumero, direBc, rangerLot } from '@/lib/attribution-lot'
import { calculerBudget } from '@/lib/budgets'
import { aujourdhui } from '@/lib/calculs'
import { listerAValider, listerClients, listerToutesCampagnes } from '@/lib/donnees'
import { lireBuying, periodeDe } from '@/lib/donnees-buying'
import { usd } from '@/lib/format'
import { enDollarsSiPossible } from '@/lib/meta-libelles'
import { paramsPeriode } from '@/lib/periodes'
import { createClient } from '@/lib/supabase/server'
import type { Budget } from '@/lib/types'

export const metadata: Metadata = { title: 'Attribuer en lot' }

const CHEMIN = '/media-buying/attribuer-lot'

// Attribuer en lot (ligne 10, maquette validée le 15/12/2026) : Rubis lit le client et le numéro de bon de commande dans le nom
// de la campagne, ou dans son tag Meta, et range les campagnes non attribuées par client. Tu vérifies, puis tu valides d'un coup.
export default async function AttribuerEnLot({ searchParams }: { searchParams: Promise<{ periode?: string | string[]; du?: string | string[]; au?: string | string[] }> }) {
  const sp = await searchParams
  const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
  // Sans choix : cette année. « Maximum » s'écrit periode=max.
  const periode = periodeDe(un(sp.periode) || (un(sp.du) ? '' : 'annee'), un(sp.du), un(sp.au))
  const suite = new URLSearchParams(periode.cle ? paramsPeriode(periode) : [['periode', 'max']]).toString()
  const retour = `${CHEMIN}?${suite}`
  const supabase = await createClient()
  const [toutes, clients, { ouverts }, campagnesPlan, devis, budgets, factures, tags] = await Promise.all([
    lireBuying(periode),
    listerClients(),
    listerAValider(),
    listerToutesCampagnes(),
    supabase.from('devis').select('id,numero,client_id').then((r) => (r.data ?? []) as { id: string; numero: string | null; client_id: string }[]),
    // Tous mes budgets, ouverts ou non : un numéro lu peut être celui d'un bon terminé.
    supabase.from('budgets').select('id,client_id,genre,numero,etat,facture_id').then((r) => (r.data ?? []) as Pick<Budget, 'id' | 'client_id' | 'genre' | 'numero' | 'etat' | 'facture_id'>[]),
    // Une avance porte le numéro de sa facture, et celui du devis de cette facture.
    supabase.from('factures').select('id,numero,devis_id').not('numero', 'is', null).then((r) => (r.data ?? []) as { id: string; numero: string | null; devis_id: string | null }[]),
    // Tant que la colonne n'existe pas, aucune campagne n'a de tag.
    supabase.from('meta_campagnes').select('id,etiquettes').then((r) => new Map(((r.data ?? []) as { id: string; etiquettes: unknown }[]).map((c) => [c.id, Array.isArray(c.etiquettes) ? (c.etiquettes as unknown[]).filter((e): e is string => typeof e === 'string') : []]))),
  ])
  // Les campagnes créées chez Meta, sans bon de commande, qui ont diffusé sur la période.
  const libres = toutes.filter((l) => l.meta && !l.plan && !l.interne && !l.rattache && ((l.chiffres?.impressions ?? 0) > 0 || (l.chiffres?.depense ?? 0) > 0))
  const connu = new Set(clients.map((c) => c.id))
  const facture = new Map(factures.map((f) => [f.id, f]))
  const numeroDevis = new Map(devis.map((d) => [d.id, d.numero]))
  // Un budget et les numéros qui le désignent : « BC 202523412 », ou « Avance FAC 2026-006 » et le devis de cette facture.
  const connus = budgets
    .filter((b) => connu.has(b.client_id))
    .map((b) => {
      const f = b.facture_id ? facture.get(b.facture_id) : undefined
      const numeros = (b.genre === 'bc' ? [b.numero] : [f?.numero, f?.devis_id ? numeroDevis.get(f.devis_id) : null]).flatMap((n) => clesDuNumero(n))
      return { id: b.id, client_id: b.client_id, numeros, nom: b.genre === 'bc' ? direBc(b.numero ?? '') : `Avance ${f?.numero ?? ''}`.trim(), etat: b.etat }
    })
  // Ce qui reste à répartir sur chaque budget ouvert.
  const restes = connus
    .filter((b) => b.etat === 'ouvert')
    .flatMap((b) => {
      const o = ouverts.find((x) => x.id === b.id)
      if (!o) return []
      const { dollars } = calculerBudget({ budget: o.budget, commission_pct: o.commission_pct, part_pct: o.part_pct, taux: o.taux, transaction_pct: o.transaction_pct })
      const reparti = campagnesPlan.filter((x) => x.budget.id === b.id).reduce((s, x) => s + x.budget_usd, 0)
      const reste = Math.round((dollars - reparti) * 100) / 100
      return [{ ...b, reste, dit: `${b.nom} · reste ${usd(Math.max(reste, 0))}` }]
    })
  const campagnes = libres.map((l) => {
    const m = l.meta!
    const t = m.totaux
    const dollars = t ? (m.compte.devise === 'USD' ? t.depense : t.dollars) : 0
    return { id: m.id, nom: m.nom, tags: tags.get(m.id) ?? [], depense: dollars === null ? null : Math.ceil(Math.round((dollars ?? 0) * 10000) / 100) / 100, depenseDite: t ? enDollarsSiPossible(t.depense, m.compte.devise, t.dollars).dit : usd(0) }
  })
  const liste = rangerLot(campagnes, { clients, ouverts: restes, tous: connus, devis: new Map(devis.flatMap((d) => clesDuNumero(d.numero).map((n) => [n, d.client_id] as const))), retour })

  return (
    <>
      <Entete
        titre="Attribuer en lot"
        sous="Rubis lit le client et le numéro de bon de commande dans le nom de la campagne, ou dans son tag Meta. Tu vérifies, puis tu valides tout d’un coup."
        retour={{ href: '/media-buying?vue=non-attribuees', label: 'Media buying' }}
        actions={<ChoixDates chemin={CHEMIN} autres="" cle={periode.cle} du={periode.depuis} au={periode.jusqua} jour={aujourdhui()} defaut />}
      />
      <AttribuerLot key={suite} groupes={liste} periode={periode.cle === 'annee' ? `en ${periode.jusqua.slice(0, 4)}` : periode.depuis ? 'sur la période' : 'depuis le début'} />
      <p className="petit" style={{ maxWidth: 980 }}>
        Comme aujourd’hui : le budget réservé ne peut pas être sous la dépense, ni dépasser le reste du bon de commande, et la campagne prend son nom Rubis chez Meta. Une campagne déjà finie garde son nom chez Meta : elle arrive « Terminée », avec ses vraies dates. Une campagne dont le bon de commande n’existe pas encore attend sa création.
      </p>
    </>
  )
}
