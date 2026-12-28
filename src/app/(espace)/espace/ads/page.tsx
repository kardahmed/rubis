import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'
import { lireAnalyse, lireFiltres } from '@/components/CampagnesClient'
import { CarteAds } from '@/components/CarteAds'
import { CorpsAds } from '@/components/CorpsAds'
import { FiltreSocietes, compterParSociete, societeChoisie } from '@/components/FiltreSocietes'
import { ResultatsComplets } from '@/components/ResultatsComplets'
import { ResultatsOnglets } from '@/components/ResultatsOnglets'
import { Entete, LienBouton } from '@/components/ui'
import { aujourdhui } from '@/lib/calculs'
import { QuiRepond } from '@/components/QuiRepond'
import { RecommandationEspace } from '@/components/RecommandationEspace'
import { lireCarte } from '@/lib/donnees-carte'
import { lireQuiRepond } from '@/lib/donnees-qui-repond'
import { lireMesAds, lireMonEspace, nomBudgetClient, societesDeLEspace, type MesAds } from '@/lib/espace-client'
import { lireMesProjets } from '@/lib/espace-projets'
import { budgetRegarde, nomPourClient, resultatsDuBudget } from '@/lib/espace-resume'
import type { OngletResultats } from '@/lib/espace-resultats'
import { nombre } from '@/lib/format'
import { lireRecommandation, marqueDemande } from '@/lib/recommandation'
import { cheminEspace, clientVu, colonnesDeLaVue } from '@/lib/vue-client'

export const metadata: Metadata = { title: 'Ads' }

// L'espace Ads d'un client : son budget, ce qu'il a consommé, et ses campagnes avec leur objectif et leur résultat.
// Un particulier regarde. Une entreprise en mode « Bon de commande » crée aussi ses bons de commande et demande une campagne.
export default async function AdsClient({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [espace, toutes, params, projets, colonnesVue] = await Promise.all([lireMonEspace(), lireMesAds(), searchParams, lireMesProjets(), colonnesDeLaVue()])
  // Une agence suit ses campagnes et ses demandes client par client, dans « Mes clients ».
  if (espace?.client.type === 'agence') redirect('/espace/clients')
  if (!espace) notFound()
  const jour = aujourdhui()
  const { client } = espace
  // Un espace de groupe (maquette validée le 21/12/2026) : le filtre par société, sur ses budgets, ses campagnes et ses demandes.
  const societes = societesDeLEspace(espace)
  const choisie = societeChoisie(societes, params.societe)
  const ads: MesAds = choisie
    ? {
        ...toutes,
        budgets: toutes.budgets.filter((b) => b.societe_id === choisie),
        campagnes: toutes.campagnes.filter((c) => c.societe_id === choisie),
        demandes: toutes.demandes.filter((d) => !d.societe_id || d.societe_id === choisie),
      }
    : toutes
  const bc = client.budget_ads === 'bc'
  // Une entreprise demande une campagne ; en mode « Bon de commande », elle crée aussi ses bons de commande. Un particulier regarde.
  const entreprise = client.type === 'pro'
  const cree = bc && entreprise
  // Résultats réels (ligne 8) : il dit ce que la publicité lui a rapporté, pour son budget en cours.
  const courant = ads.budgets.find((b) => b.etat === 'ouvert')
  // « Qui répond le mieux » (ligne 9) : pour son budget en cours, sinon le dernier terminé.
  const regarde = courant ?? ads.budgets.find((b) => b.etat === 'termine')
  // La recommandation de sa dernière analyse validée (proposition validée le 27/12/2026) : pour la société choisie, sinon la
  // plus récente de son groupe.
  const recoLue = lireRecommandation(choisie, societes.length ? societes.map((s) => ({ id: s.id, nom: s.nom })) : [{ id: client.id, nom: client.nom }])
  // La carte animée (maquette validée le 21/12/2026) : à la place de « Répartition du budget », pour le même budget.
  const [quiRepond, carte] = regarde ? await Promise.all([lireQuiRepond(regarde.id), lireCarte(regarde, ads)]) : [null, null]
  const reco = await recoLue
  const demandee = reco ? toutes.demandes.find((d) => d.etat !== 'classee' && d.texte.includes(marqueDemande(reco))) : undefined
  // « Vos résultats » (maquette validée le 21/12/2026) : les résultats du budget regardé, en clair, avant les chiffres du budget.
  const resume = budgetRegarde(ads.budgets)
  const resultats = resume ? resultatsDuBudget(ads, resume) : []
  // En onglets (maquette validée le 24/12/2026) : Objectifs, ouvert par défaut, puis Meta et TikTok, toutes leurs campagnes.
  const titreResultats = resume ? nomPourClient(resume, projets) : ''
  const objectifs: OngletResultats[] = resultats.length
    ? [{ cle: 'objectifs', nom: 'Objectifs', chiffres: resultats.map((r) => ({ label: r.label, valeur: nombre(r.valeur), note: r.note })) }]
    : []
  // Le rapport de ses campagnes (maquettes validées le 27/12/2026) : dès qu'il a un budget ou une campagne.
  const rapport = toutes.budgets.length > 0 || toutes.campagnes.length > 0
  return (
    <>
      <Entete
        titre="Ads"
        sous="Vos campagnes, vos résultats et votre budget."
        actions={
          entreprise || courant || rapport ? (
            <>
              {cree && (
                <LienBouton href="/espace/bon-de-commande" genre="principal" icone="plus">
                  Créer un bon de commande
                </LienBouton>
              )}
              {entreprise && <LienBouton href="/espace/demande">Demander une campagne</LienBouton>}
              {courant && <LienBouton href={`/espace/resultats?budget=${courant.id}`}>Saisir vos résultats du mois</LienBouton>}
              {rapport && (
                <LienBouton href={choisie ? `/espace/rapport?societe=${choisie}` : '/espace/rapport'} icone="telecharger">
                  Télécharger le rapport
                </LienBouton>
              )}
            </>
          ) : undefined
        }
      />
      <FiltreSocietes societes={societes} comptes={compterParSociete(toutes.campagnes, (c) => c.societe_id)} choisie={choisie} base={cheminEspace('/espace/ads')} params={params} />
      {resume && (
        <Suspense fallback={<ResultatsOnglets titre={titreResultats} onglets={objectifs} />}>
          <ResultatsComplets ads={ads} budget={resume} titre={titreResultats} objectifs={objectifs} />
        </Suspense>
      )}
      {reco && <RecommandationEspace reco={reco} demandeLe={demandee?.date ?? null} />}
      <CorpsAds
        budgetAds={client.budget_ads}
        ads={ads}
        jour={jour}
        tableau={{ base: cheminEspace('/espace/ads'), filtres: lireFiltres(params), choix: colonnesVue ?? espace.colonnes, garde: choisie ? [['societe', choisie]] : [], vue: clientVu(), analyse: lireAnalyse(params) }}
        carte={carte ? <CarteAds carte={carte} /> : null}
      />
      {quiRepond && regarde && <QuiRepond q={quiRepond} sous={regarde.genre === 'bc' ? `Bon de commande ${nomBudgetClient(regarde).replace(/^BC\s*/i, '')}` : `Budget ${nomBudgetClient(regarde)}`} carte={Boolean(carte)} />}
    </>
  )
}
