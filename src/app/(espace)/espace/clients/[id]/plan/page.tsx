import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { TableCampagnesClient } from '@/components/espace'
import { Pastille } from '@/components/pastilles'
import { Remarque } from '@/components/plan'
import { Entete, Tuiles } from '@/components/ui'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { lireAdsClientAgence, lireClientAgence, lireMonEspace, nomBudgetClient } from '@/lib/espace-client'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Plan média' }

// Le plan média d'un client de l'agence, bon de commande par bon de commande, quand c'est son agence partenaire qui l'a fait :
// l'agence le voit sans rien accepter, campagne par campagne.
export default async function PlanClientAgence({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [espace, fiche] = await Promise.all([lireMonEspace(), lireClientAgence(id)])
  if (!espace || espace.client.type !== 'agence' || !fiche) notFound()
  const ads = await lireAdsClientAgence(id)
  const jour = aujourdhui()
  const budgets = ads.budgets.filter((b) => b.etat === 'ouvert' || b.etat === 'termine')
  const auteur = espace.agence?.nom || 'votre agence'

  return (
    <>
      <Entete
        retour={{ href: `/espace/clients/${fiche.client.id}`, label: fiche.client.nom }}
        titre="Plan média"
        etiquette={
          <Pastille genre="neutre" icone="coche">
            Fait par {auteur}
          </Pastille>
        }
        sous={`Le plan média de ${fiche.client.nom}. Il a été préparé par ${auteur} : vous n’avez rien à valider.`}
      />
      {budgets.length === 0 && <p className="sous">Aucun plan média pour ce client pour l’instant.</p>}
      {budgets.map((b) => {
        const campagnes = ads.campagnes.filter((c) => c.budget_id === b.id)
        const reparti = campagnes.reduce((s, c) => s + c.budget_da, 0)
        return (
          <section key={b.id} className="pile">
            <h2>
              {nomBudgetClient(b)}, du {dateFr(b.date)}
            </h2>
            <Tuiles
              chiffres={[
                { label: 'Budget du bon de commande', valeur: da(b.budget), note: b.etat === 'termine' ? 'Terminé' : 'En cours' },
                { label: 'Réparti sur les campagnes', valeur: da(reparti), note: `${campagnes.length} campagne${campagnes.length > 1 ? 's' : ''}` },
                { label: 'Reste à répartir', valeur: da(Math.max(0, b.budget - reparti)), note: 'Votre agence le répartit' },
              ]}
            />
            {campagnes.length === 0 ? <p className="sous">Aucune campagne sur ce bon de commande pour l’instant.</p> : <TableCampagnesClient campagnes={campagnes} jour={jour} />}
          </section>
        )
      })}
      <Remarque>Pour changer une campagne, la mettre en pause ou l’arrêter, écrivez à votre agence : elle décide et fait le changement.</Remarque>
    </>
  )
}
