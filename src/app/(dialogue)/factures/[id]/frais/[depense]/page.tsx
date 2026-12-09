import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormFraisFacture } from '@/components/FormsTresorerie'
import { aujourdhui } from '@/lib/calculs'
import { estIdentifiant, lireFacture } from '@/lib/donnees'
import { listerComptes } from '@/lib/donnees-tresorerie'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Modifier le frais' }

// Modifier un frais de la facture (demandé le 09/12/2026) : ce que c'est, la date, le montant, le compte.
export default async function ModifierFrais({ params }: { params: Promise<{ id: string; depense: string }> }) {
  const { id, depense } = await params
  const facture = await lireFacture(id)
  if (!facture) notFound()
  if (facture.statut !== 'validee' || !facture.numero || !estIdentifiant(depense)) redirect(`/factures/${facture.id}`)
  const supabase = await createClient()
  const [{ data }, comptes] = await Promise.all([
    supabase.from('mouvements').select('id,date,libelle,montant,de,categorie').eq('id', depense).eq('facture_id', facture.id).eq('genre', 'depense').maybeSingle(),
    listerComptes(),
  ])
  if (!data) redirect(`/factures/${facture.id}`)
  return (
    <FormFraisFacture
      facture={{ id: facture.id, numero: facture.numero, client_nom: facture.client_nom }}
      comptes={comptes}
      jour={aujourdhui()}
      frais={{ id: data.id, libelle: data.libelle ?? '', date: data.date, montant: Number(data.montant), compte: data.de, categorie: data.categorie ?? null }}
    />
  )
}
