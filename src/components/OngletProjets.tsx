// L'onglet « Projets » de la fiche d'un client (maquette validée le 18/12/2026) : ses projets de l'année en cartes, ce qui
// bloque et ce qui reste ; ou son planning, toutes les tâches de ses projets par mois.
import Link from 'next/link'
import { aujourdhui } from '@/lib/calculs'
import { listerMissions, type MissionComplete } from '@/lib/donnees-missions'
import { bloque, parDate, type Tache } from '@/lib/missions'
import type { Client } from '@/lib/types'
import { ChoixAnnee } from './FormsMissions'
import { CarteListe, CarteProjet, LigneBloque, LigneTache, PlanningMois } from './Projets'
import { Icone, LienBouton } from './ui'

type Params = Record<string, string | string[] | undefined>
const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

export async function OngletProjets({ client, sp }: { client: Client; sp: Params }) {
  const jour = aujourdhui()
  const missions = await listerMissions(client.id)
  const courante = jour.slice(0, 4)
  const annees = Array.from(new Set([courante, ...missions.map((m) => m.debut.slice(0, 4))])).sort((a, b) => b.localeCompare(a))
  const annee = annees.includes(un(sp.annee)) ? un(sp.annee) : courante
  const planning = un(sp.affichage) === 'planning'
  // Les projets de l'année : ceux dont la période touche l'année (un projet en cours sans fin continue).
  const deLAnnee = missions.filter((m) => m.debut <= `${annee}-12-31` && (m.fin ?? (m.statut === 'en_cours' ? '9999-12-31' : m.debut)) >= `${annee}-01-01`)
  const base = `/clients/${client.id}`
  const depuis = planning ? 'fiche-planning' : 'fiche'
  const titrePage = (m: MissionComplete, t: Tache) => (t.page_id ? (m.pages.find((p) => p.id === t.page_id)?.titre ?? 'Brief') : 'Brief')
  const lienTache = (m: MissionComplete, t: Tache) => `${base}/projets/${m.id}/tache?id=${t.id}&depuis=${depuis}`
  const enCours = deLAnnee.filter((m) => m.statut === 'en_cours')
  const avecProjet = (liste: MissionComplete[], garder: (t: Tache) => boolean) =>
    liste.flatMap((m) => m.taches.filter(garder).map((t) => ({ m, t }))).sort((a, b) => parDate(a.t, b.t))
  const bloquees = avecProjet(enCours, (t) => bloque(t, jour))
  const reste = avecProjet(enCours, (t) => t.etat !== 'fait' && !bloque(t, jour))
  const suffixe = annee === courante ? '' : `&annee=${annee}`
  const toutes = deLAnnee.flatMap((m) => m.taches)
  const projetDe = new Map(deLAnnee.flatMap((m) => m.taches.map((t) => [t.id, m] as const)))

  return (
    <>
      <div className="ligne entre">
        <div className="ligne">
          <nav className="segment controle pj-segment" aria-label="Affichage">
            <Link href={`${base}?onglet=projets${suffixe}`} aria-current={planning ? undefined : 'true'} scroll={false}>
              Projets
            </Link>
            <Link href={`${base}?onglet=projets&affichage=planning${suffixe}`} aria-current={planning ? 'true' : undefined} scroll={false}>
              Planning
            </Link>
          </nav>
          {annees.length > 1 && <ChoixAnnee annees={annees} valeur={annee} lien={`${base}?onglet=projets${planning ? '&affichage=planning' : ''}&annee=`} />}
        </div>
        <LienBouton href={`${base}/projets/nouveau`} genre="principal" icone="plus">
          Nouveau projet
        </LienBouton>
      </div>

      {planning ? (
        <CarteListe titre="Planning" compte={`${toutes.length} tâches, ${toutes.filter((t) => t.cle).length} étapes clés`} defile="haut">
          <PlanningMois
            taches={toutes}
            jour={jour}
            lien={(t) => lienTache(projetDe.get(t.id) as MissionComplete, t)}
            page={(t) => titrePage(projetDe.get(t.id) as MissionComplete, t)}
            projet={(t) => (projetDe.get(t.id) as MissionComplete).nom}
          />
        </CarteListe>
      ) : deLAnnee.length === 0 ? (
        <div className="pj-vide">
          <Icone nom="dossier" taille={24} />
          <span className="fort">Aucun projet pour ce client en {annee}.</span>
        </div>
      ) : (
        <>
          <div className="pj-galerie">
            {deLAnnee.map((m) => (
              <CarteProjet key={m.id} m={m} href={`${base}/projets/${m.id}`} pages={m.pages} taches={m.taches} jour={jour} />
            ))}
          </div>
          {enCours.length > 0 && (
            <div className="pj-deux">
              <CarteListe titre="Ce qui bloque" compte={`${bloquees.length} ${bloquees.length > 1 ? 'tâches' : 'tâche'}`}>
                {bloquees.length ? (
                  <ul className="pj-liste">
                    {bloquees.map(({ m, t }) => (
                      <LigneBloque key={t.id} t={t} jour={jour} href={lienTache(m, t)} page={titrePage(m, t)} projet={m.nom} />
                    ))}
                  </ul>
                ) : (
                  <p className="sous" style={{ padding: '14px 24px' }}>
                    Rien ne bloque.
                  </p>
                )}
              </CarteListe>
              <CarteListe titre="Ce qui reste" compte={`${reste.length} ${reste.length > 1 ? 'tâches' : 'tâche'}`} defile>
                {reste.length ? (
                  <ul className="pj-liste">
                    {reste.map(({ m, t }) => (
                      <LigneTache key={t.id} t={t} jour={jour} href={lienTache(m, t)} page={titrePage(m, t)} projet={m.nom} />
                    ))}
                  </ul>
                ) : (
                  <p className="sous" style={{ padding: '14px 24px' }}>
                    Tout est fait.
                  </p>
                )}
              </CarteListe>
            </div>
          )}
        </>
      )}
    </>
  )
}
