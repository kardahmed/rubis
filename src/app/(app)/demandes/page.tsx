import type { Metadata } from 'next'
import Link from 'next/link'
import { traiterDemande } from '@/app/(app)/clients/actions'
import { Remarque } from '@/components/plan'
import { Entete, classeBouton } from '@/components/ui'
import { champsDemande } from '@/lib/ads'
import { nomBudget } from '@/lib/budgets'
import { dateFr, jourDe } from '@/lib/calculs'
import { listerAValider, listerDemandes, type DemandeSuivie } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Demandes de campagne' }

const STATUTS: Record<string, { label: string; style: React.CSSProperties }> = {
  envoyee: { label: 'À traiter', style: { background: 'var(--ambre-fond)', color: 'var(--ambre)' } },
  preparee: { label: 'Campagne préparée', style: { background: 'var(--vert-fond)', color: 'var(--vert)' } },
  classee: { label: 'Classée sans campagne', style: { background: 'var(--remplissage)', color: 'var(--gris)' } },
  traitee: { label: 'Traitée', style: { background: 'var(--remplissage)', color: 'var(--gris)' } },
}
const FILTRES: [string, string][] = [
  ['', 'Toutes'],
  ['envoyee', 'À traiter'],
  ['preparee', 'Campagne préparée'],
  ['classee', 'Classée'],
]

// Toutes les demandes de campagne de mes clients, avec leur statut. Je n'ai pas besoin d'ouvrir chaque fiche client.
export default async function Demandes({ searchParams }: { searchParams: Promise<{ etat?: string | string[]; client?: string | string[] }> }) {
  const { etat, client } = await searchParams
  const [toutes, { ouverts }] = await Promise.all([listerDemandes(), listerAValider()])
  const filtre = typeof etat === 'string' ? etat : ''
  const clientId = typeof client === 'string' ? client : ''
  const liste = toutes.filter((d) => (!filtre || d.etat === filtre || (filtre === 'classee' && d.etat === 'traitee')) && (!clientId || d.client_id === clientId))
  const aTraiter = toutes.filter((d) => d.etat === 'envoyee').length
  const clients = [...new Map(toutes.map((d) => [d.client_id, d.client_nom])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'fr'))
  const lien = (e: string, c = clientId) => `/demandes${e || c ? `?${new URLSearchParams({ ...(e ? { etat: e } : {}), ...(c ? { client: c } : {}) })}` : ''}`
  // Le bon de commande où préparer la campagne : celui choisi par le client, sinon son dernier ouvert.
  const bcDe = (d: DemandeSuivie) => {
    const siens = ouverts.filter((b) => b.client_id === d.client_id)
    const choisi = champsDemande(d.texte)['Bon de commande']?.split(',')[0]
    return siens.find((b) => choisi && nomBudget(b) === choisi) ?? siens[0]
  }

  return (
    <>
      <Entete titre="Demandes de campagne" sous={aTraiter === 0 ? 'Aucune demande à traiter.' : `${aTraiter} ${aTraiter > 1 ? 'demandes à traiter' : 'demande à traiter'}.`} />
      <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
        {FILTRES.map(([e, l]) => (
          <Link key={e} href={lien(e)} className={classeBouton(filtre === e ? 'principal' : undefined)}>
            {l}
          </Link>
        ))}
        {clients.length > 1 && (
          <form action="/demandes" className="ligne" style={{ gap: 8, marginLeft: 'auto' }}>
            {filtre && <input type="hidden" name="etat" value={filtre} />}
            <select name="client" className="choix" defaultValue={clientId} aria-label="Client">
              <option value="">Tous les clients</option>
              {clients.map(([id, nom]) => (
                <option key={id} value={id}>
                  {nom}
                </option>
              ))}
            </select>
            <button type="submit" className={classeBouton()}>
              Filtrer
            </button>
          </form>
        )}
      </div>
      {liste.length === 0 ? (
        <p className="sous">Aucune demande ici.</p>
      ) : (
        <div className="tableau bloc">
          <table style={{ minWidth: 900 }}>
            <thead>
              <tr>
                <th scope="col">Reçue le</th>
                <th scope="col">Client</th>
                <th scope="col">Demande</th>
                <th scope="col">Statut</th>
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              {liste.map((d) => {
                const c = champsDemande(d.texte)
                const resume = [c['Plateforme'], c['Objectif de campagne'] ?? c['Objectif'], c['Lieu de conversion'], c['Objectif de performance']].filter(Boolean).join(', ')
                const bc = bcDe(d)
                return (
                  <tr key={d.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(jourDe(d.created_at))}</td>
                    <td>
                      <Link href={`/clients/${d.client_id}`} className="fort" style={{ color: 'inherit' }}>
                        {d.client_nom}
                      </Link>
                    </td>
                    <td>
                      <details>
                        <summary style={{ cursor: 'pointer' }}>
                          <span className="fort">{resume || 'Demande de campagne'}</span>
                          <span className="petit" style={{ display: 'block' }}>
                            {[c['Zone'], c['Budget souhaité']].filter(Boolean).join(', ')}
                          </span>
                        </summary>
                        <p className="sous" style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere', marginTop: 8 }}>
                          {d.texte}
                        </p>
                      </details>
                    </td>
                    <td>
                      <span className="petit fort" style={{ ...STATUTS[d.etat]?.style, padding: '4px 10px', borderRadius: 999, whiteSpace: 'nowrap' }}>
                        {STATUTS[d.etat]?.label ?? d.etat}
                      </span>
                      {d.traitee_le && <span className="petit" style={{ display: 'block', marginTop: 6 }}>le {dateFr(d.traitee_le)}</span>}
                    </td>
                    <td>
                      {d.etat === 'envoyee' ? (
                        <div className="pile" style={{ gap: 8, justifyItems: 'end' }}>
                          <Link
                            href={bc ? `/plan/campagne?budget=${bc.id}&demande=${d.id}` : `/clients/${d.client_id}`}
                            className={classeBouton('principal')}
                            style={{ whiteSpace: 'nowrap' }}
                          >
                            {bc ? 'Préparer la campagne' : 'Ouvrir un bon de commande'}
                          </Link>
                          <form action={traiterDemande}>
                            <input type="hidden" name="id" value={d.id} />
                            <button type="submit" className={classeBouton()} style={{ whiteSpace: 'nowrap' }}>
                              Classer sans campagne
                            </button>
                          </form>
                        </div>
                      ) : d.campagne ? (
                        <Link href={`/clients/${d.client_id}/budgets/${d.campagne.budget_id}`} className="petit" style={{ overflowWrap: 'anywhere' }}>
                          {d.campagne.nom}
                        </Link>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <Remarque>« Préparer la campagne » ouvre le plan média du bon de commande, déjà rempli avec la demande. La demande passe « Campagne préparée » quand la campagne est enregistrée.</Remarque>
      <Remarque>Le client suit le même statut dans son espace, « Mes demandes ».</Remarque>
    </>
  )
}
