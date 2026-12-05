import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { CorpsAds } from '@/components/CorpsAds'
import { Entete, LienBouton } from '@/components/ui'
import { aujourdhui } from '@/lib/calculs'
import { lireMesAds, lireMonEspace } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Ads' }

// L'espace Ads d'un client : son budget, ce qu'il a consommé, et ses campagnes avec leur objectif et leur résultat.
// Un particulier regarde. Une entreprise en mode « Bon de commande » crée aussi ses bons de commande et demande une campagne.
export default async function AdsClient() {
  const [espace, ads] = await Promise.all([lireMonEspace(), lireMesAds()])
  // Une agence suit ses campagnes et ses demandes client par client, dans « Mes clients ».
  if (espace?.client.type === 'agence') redirect('/espace/clients')
  if (!espace) notFound()
  const jour = aujourdhui()
  const { client } = espace
  const bc = client.budget_ads === 'bc'
  // Une entreprise demande une campagne ; en mode « Bon de commande », elle crée aussi ses bons de commande. Un particulier regarde.
  const entreprise = client.type === 'pro'
  const cree = bc && entreprise
  return (
    <>
      <Entete
        titre="Ads"
        sous="Vos campagnes, vos résultats et votre budget."
        actions={
          entreprise ? (
            <>
              {cree && (
                <LienBouton href="/espace/bon-de-commande" genre="principal" icone="plus">
                  Créer un bon de commande
                </LienBouton>
              )}
              <LienBouton href="/espace/demande">Demander une campagne</LienBouton>
            </>
          ) : undefined
        }
      />
      <CorpsAds budgetAds={client.budget_ads} ads={ads} jour={jour} />
    </>
  )
}
