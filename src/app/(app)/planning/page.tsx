import type { Metadata } from 'next'
import { ChoixClient } from '@/components/FormsMissions'
import { CarteListe, LigneBloque, PlanningMois } from '@/components/Projets'
import { Entete } from '@/components/ui'
import { aujourdhui } from '@/lib/calculs'
import { listerTachesPlanning, type TachePlanning } from '@/lib/donnees-missions'
import { bloque, parDate } from '@/lib/missions'

export const metadata: Metadata = { title: 'Planning' }

// Le planning de tous mes clients (maquettes validées le 18/12/2026) : les tâches de leurs projets en cours, par mois, et ce qui
// bloque. Un client à la fois avec le filtre.
export default async function Planning({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const jour = aujourdhui()
  const toutes = await listerTachesPlanning()
  const clients = Array.from(new Map(toutes.map((t) => [t.client_id, t.client_nom])).entries()).sort((a, b) => a[1].localeCompare(b[1]))
  const choisi = typeof sp.client === 'string' && clients.some(([id]) => id === sp.client) ? sp.client : ''
  const taches = choisi ? toutes.filter((t) => t.client_id === choisi) : toutes
  const bloquees = taches.filter((t) => bloque(t, jour)).sort(parDate)
  const lien = (t: TachePlanning) => `/clients/${t.client_id}/projets/${t.mission_id}/tache?id=${t.id}&depuis=general`
  const projet = (t: TachePlanning) => `${t.client_nom}, ${t.mission_nom}`
  const avenir = taches.filter((t) => t.etat !== 'fait')
  return (
    <>
      <Entete titre="Planning" sous="Les tâches des projets en cours de tous tes clients." actions={clients.length > 1 ? <ChoixClient clients={clients} valeur={choisi} /> : undefined} />
      {bloquees.length > 0 && (
        <CarteListe titre="Ce qui bloque" compte={`${bloquees.length} ${bloquees.length > 1 ? 'tâches' : 'tâche'}`}>
          <ul className="pj-liste">
            {bloquees.map((t) => (
              <LigneBloque key={t.id} t={t} jour={jour} href={lien(t)} page={t.page_titre} projet={projet(t)} />
            ))}
          </ul>
        </CarteListe>
      )}
      <CarteListe titre="À venir" compte={`${avenir.length} ${avenir.length > 1 ? 'tâches' : 'tâche'}, ${avenir.filter((t) => t.cle).length} étapes clés`} defile="haut">
        <PlanningMois taches={avenir} jour={jour} lien={(t) => lien(t as TachePlanning)} page={(t) => (t as TachePlanning).page_titre} projet={(t) => projet(t as TachePlanning)} />
      </CarteListe>
    </>
  )
}
