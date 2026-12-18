import type { Metadata } from 'next'
import { ChoixClient } from '@/components/FormsMissions'
import { CalendrierMois } from '@/components/Projets'
import { Pastille } from '@/components/pastilles'
import { Entete, Icone } from '@/components/ui'
import { aujourdhui } from '@/lib/calculs'
import { listerTachesPlanning, type TachePlanning } from '@/lib/donnees-missions'
import { enAttente, enRetard, initialesDe, type Tache } from '@/lib/missions'

export const metadata: Metadata = { title: 'Planning' }

// Le planning de tous mes clients (maquettes validées le 18/12/2026) : les tâches de leurs projets en cours, au mois, un client à
// la fois avec le filtre. Vendredi et samedi en colonnes étroites. Une tâche s'ouvre en fenêtre.
export default async function Planning({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const jour = aujourdhui()
  const toutes = await listerTachesPlanning()
  const clients = Array.from(new Map(toutes.map((t) => [t.client_id, t.client_nom])).entries()).sort((a, b) => a[1].localeCompare(b[1]))
  const choisi = typeof sp.client === 'string' && clients.some(([id]) => id === sp.client) ? sp.client : ''
  const mois = typeof sp.mois === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mois) ? sp.mois : jour.slice(0, 7)
  const taches = choisi ? toutes.filter((t) => t.client_id === choisi) : toutes
  const attente = taches.filter((t) => enAttente(t)).length
  const retard = taches.filter((t) => enRetard(t, jour)).length
  const parId = new Map(taches.map((t) => [t.id, t]))
  const de = (t: Tache) => parId.get(t.id) as TachePlanning
  const lien = (t: Tache) => `/clients/${de(t).client_id}/projets/${t.mission_id}/tache?id=${t.id}&depuis=general`
  const lienMois = (m: string) => `/planning?${choisi ? `client=${choisi}&` : ''}mois=${m}`
  const affiches = choisi ? clients.filter(([id]) => id === choisi) : clients
  return (
    <>
      <Entete titre="Planning" />
      <div className="ligne" style={{ gap: 12, flexWrap: 'wrap' }}>
        {clients.length > 1 && <ChoixClient clients={clients} valeur={choisi} />}
        {attente > 0 && (
          <Pastille genre="attention" icone="horloge">
            {attente} en attente du client
          </Pastille>
        )}
        {retard > 0 && (
          <Pastille genre="alerte" icone="alerte">
            {retard} en retard
          </Pastille>
        )}
      </div>
      {affiches.length > 0 && (
        <div className="pj-legende">
          {affiches.map(([id, nom]) => (
            <span key={id}>
              <b>{initialesDe(nom)}</b>
              {nom}
            </span>
          ))}
          <span>
            <Icone nom="oeil" taille={14} />
            Étape clé, visible par le client
          </span>
        </div>
      )}
      <section className="pile">
        <CalendrierMois taches={taches} jour={jour} mois={mois} lien={lien} initiales={(t) => initialesDe(de(t).client_nom)} lienMois={lienMois} />
      </section>
    </>
  )
}
