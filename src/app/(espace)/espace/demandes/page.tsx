import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Entete, LienBouton } from '@/components/ui'
import { champsDemande } from '@/lib/ads'
import { dateFr } from '@/lib/calculs'
import { lireMesDemandes, lireMonEspace } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Mes demandes' }

const STATUTS: Record<string, { label: string; style: React.CSSProperties }> = {
  envoyee: { label: 'En attente', style: { background: 'var(--ambre-fond)', color: 'var(--ambre)' } },
  preparee: { label: 'Campagne préparée', style: { background: 'var(--vert-fond)', color: 'var(--vert)' } },
  classee: { label: 'Classée', style: { background: 'var(--remplissage)', color: 'var(--gris)' } },
  traitee: { label: 'Traitée', style: { background: 'var(--remplissage)', color: 'var(--gris)' } },
}

// Les demandes de campagne d'une entreprise, avec leur statut. Une campagne préparée se retrouve dans « Ads ».
export default async function MesDemandes() {
  const [espace, demandes] = await Promise.all([lireMonEspace(), lireMesDemandes()])
  // Une agence suit ses campagnes et ses demandes client par client, dans « Mes clients ».
  if (espace?.client.type === 'agence') redirect('/espace/clients')
  if (!espace || espace.client.type !== 'pro') notFound()
  const attente = demandes.filter((d) => d.etat === 'envoyee').length
  return (
    <>
      <Entete
        titre="Mes demandes"
        sous={attente ? `${attente} ${attente > 1 ? 'demandes attendent' : 'demande attend'} votre agence.` : 'Demandez une campagne : votre agence prépare le plan média.'}
        actions={<LienBouton href="/espace/demande">Demander une campagne</LienBouton>}
      />
      {demandes.length === 0 ? (
        <p className="sous">Vous n’avez encore envoyé aucune demande.</p>
      ) : (
        <div className="tableau bloc">
          <table style={{ minWidth: 700 }}>
            <thead>
              <tr>
                <th scope="col">Envoyée le</th>
                <th scope="col">Demande</th>
                <th scope="col">Statut</th>
              </tr>
            </thead>
            <tbody>
              {demandes.map((d) => {
                const c = champsDemande(d.texte)
                const resume = [c['Plateforme'], c['Objectif de campagne'] ?? c['Objectif'], c['Lieu de conversion'], c['Objectif de performance']].filter(Boolean).join(', ')
                return (
                  <tr key={d.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(d.date)}</td>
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
                      {d.etat === 'preparee' && (
                        <Link href="/espace/ads" className="petit" style={{ display: 'block', marginTop: 6, overflowWrap: 'anywhere' }}>
                          {d.campagne ? `Voir ${d.campagne} dans Ads` : 'Voir dans Ads'}
                        </Link>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
