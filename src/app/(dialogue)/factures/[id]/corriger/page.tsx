import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormCorrigerFacture } from '@/components/FormCorrigerFacture'
import { ajouterJours, aujourdhui, joursEntre } from '@/lib/calculs'
import { lireDevis, lireFacture, lireProfil } from '@/lib/donnees'
import { nombre } from '@/lib/format'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Corriger la facture' }

export default async function CorrigerFacture({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [facture, profil] = await Promise.all([lireFacture(id), lireProfil()])
  if (!facture) notFound()
  const supabase = await createClient()
  const { data } = await supabase.from('factures').select('remplacee_par').eq('id', facture.id).maybeSingle()
  // Seule une facture émise, pas encore annulée ni corrigée, se corrige.
  if (facture.statut !== 'validee' || data?.remplacee_par || facture.avoir >= facture.total) redirect(`/factures/${facture.id}`)

  // Montants de départ : ceux des lignes qui portent le nom d'une activité ; sinon tout sur la première activité.
  const montants = profil.activites.map((a) => facture.lignes.filter((l) => l.designation === a.nom).reduce((s, l) => s + l.net, 0))
  const reconnus = montants.reduce((s, m) => s + m, 0) === facture.total
  const depart = reconnus ? montants : profil.activites.map((_, i) => (i === 0 ? facture.total : 0))
  const devis = facture.devis_id ? await lireDevis(facture.devis_id) : null
  const jour = aujourdhui()
  const delai = Math.max(joursEntre(facture.date, facture.echeance), 0)

  return (
    <FormCorrigerFacture
      facture={{ id: facture.id, numero: facture.numero ?? '', client_nom: facture.client_nom, total: facture.total, date: facture.date, paye: facture.paye }}
      devis={devis ? { numero: devis.numero, total: devis.total } : null}
      activites={profil.activites}
      depart={depart.map((m) => (m > 0 ? nombre(m) : ''))}
      defauts={{ date: jour, echeance: ajouterJours(jour, delai || profil.delai_jours) }}
      prochainFacture={`${profil.prefixe_facture}${String(profil.prochain_facture).padStart(3, '0')}`}
      prochainAvoir={`${profil.prefixe_avoir}${String(profil.prochain_avoir).padStart(3, '0')}`}
    />
  )
}
