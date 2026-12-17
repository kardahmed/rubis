import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { lireFiltres } from '@/components/CampagnesClient'
import { CorpsAds } from '@/components/CorpsAds'
import { Entete, LienBouton } from '@/components/ui'
import { aujourdhui } from '@/lib/calculs'
import { QuiRepond } from '@/components/QuiRepond'
import { lireQuiRepond } from '@/lib/donnees-qui-repond'
import { lireMesAds, lireMonEspace, nomBudgetClient } from '@/lib/espace-client'
import { cheminEspace } from '@/lib/vue-client'

export const metadata: Metadata = { title: 'Ads' }

// L'espace Ads d'un client : son budget, ce qu'il a consommé, et ses campagnes avec leur objectif et leur résultat.
// Un particulier regarde. Une entreprise en mode « Bon de commande » crée aussi ses bons de commande et demande une campagne.
export default async function AdsClient({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [espace, ads, params] = await Promise.all([lireMonEspace(), lireMesAds(), searchParams])
  // Une agence suit ses campagnes et ses demandes client par client, dans « Mes clients ».
  if (espace?.client.type === 'agence') redirect('/espace/clients')
  if (!espace) notFound()
  const jour = aujourdhui()
  const { client } = espace
  const bc = client.budget_ads === 'bc'
  // Une entreprise demande une campagne ; en mode « Bon de commande », elle crée aussi ses bons de commande. Un particulier regarde.
  const entreprise = client.type === 'pro'
  const cree = bc && entreprise
  // Résultats réels (ligne 8) : il dit ce que la publicité lui a rapporté, pour son budget en cours.
  const courant = ads.budgets.find((b) => b.etat === 'ouvert')
  // « Qui répond le mieux » (ligne 9) : pour son budget en cours, sinon le dernier terminé.
  const regarde = courant ?? ads.budgets.find((b) => b.etat === 'termine')
  const quiRepond = regarde ? await lireQuiRepond(regarde.id) : null
  return (
    <>
      <Entete
        titre="Ads"
        sous="Vos campagnes, vos résultats et votre budget."
        actions={
          entreprise || courant ? (
            <>
              {cree && (
                <LienBouton href="/espace/bon-de-commande" genre="principal" icone="plus">
                  Créer un bon de commande
                </LienBouton>
              )}
              {entreprise && <LienBouton href="/espace/demande">Demander une campagne</LienBouton>}
              {courant && <LienBouton href={`/espace/resultats?budget=${courant.id}`}>Saisir vos résultats du mois</LienBouton>}
            </>
          ) : undefined
        }
      />
      <CorpsAds budgetAds={client.budget_ads} ads={ads} jour={jour} tableau={{ base: cheminEspace('/espace/ads'), filtres: lireFiltres(params), choix: espace.colonnes }} />
      {quiRepond && regarde && <QuiRepond q={quiRepond} sous={regarde.genre === 'bc' ? `Bon de commande ${nomBudgetClient(regarde).replace(/^BC\s*/i, '')}` : `Budget ${nomBudgetClient(regarde)}`} />}
    </>
  )
}
