import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FormDemandeModification } from '@/components/FormDemandeModification'
import { classeBouton } from '@/components/ui'
import { etiquette } from '@/lib/demandes-plan'
import { lireAdsClientAgence, lireHistoriqueAgence, lireMonEspace, lirePlanBC, nomBudgetClient } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Demander une modification' }

// L'agence demande de changer un plan accepté : budget, zone, lien, créatif, pause ou arrêt. Une seule demande attend à la fois.
export default async function DemanderModification({ params }: { params: Promise<{ id: string; budget: string }> }) {
  const { id, budget } = await params
  const [espace, ctx, ads, historique] = await Promise.all([lireMonEspace(), lirePlanBC(budget), lireAdsClientAgence(id), lireHistoriqueAgence(budget)])
  const bc = ads.budgets.find((b) => b.id === budget)
  if (!espace || espace.client.type !== 'agence' || !ctx || ctx.client.id !== id || !bc) notFound()
  const retour = `/espace/clients/${id}/plan/${budget}`
  const campagnes = ads.campagnes.filter((c) => c.budget_id === budget)
  const ouvertes = campagnes.filter((c) => c.etat !== 'terminee')
  const enAttente = historique.demandes.some((d) => d.etat === 'envoyee')
  if (enAttente || ouvertes.length === 0 || bc.etat !== 'ouvert')
    return (
      <>
        <h1>Demander une modification</h1>
        <p className="sous">{enAttente ? 'Une demande attend déjà la réponse de votre agence. Vous pourrez en envoyer une autre après sa réponse.' : 'Ce plan n’a plus de campagne à modifier.'}</p>
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            Retour au plan
          </Link>
        </div>
      </>
    )
  return (
    <FormDemandeModification
      client={{ id, nom: ctx.client.nom }}
      bc={{ id: budget, nom: nomBudgetClient(bc), budget: bc.budget }}
      campagnes={ouvertes.map((c) => {
        const l = ctx.liens.find((x) => x.campagne_id === c.id)
        return { id: c.id, nom: etiquette(c, campagnes), etat: c.etat, budget_da: c.budget_da, consomme_da: c.consomme_da, zone: c.zone, lien_url: l?.lien_url || null, drive_url: l?.drive_url || null }
      })}
    />
  )
}
