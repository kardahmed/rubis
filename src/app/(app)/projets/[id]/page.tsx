import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Entete, Icone, LienBouton, Tuiles } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { lireProjets } from '@/lib/donnees-projets'
import { da, usd } from '@/lib/format'
import { avecSigne, bilanProjet, sortieEnDa } from '@/lib/projets'
import { enDeviseCompte } from '@/lib/tresorerie'

export const metadata: Metadata = { title: 'Projet' }

// La page d'un projet : ce qui est rentré (les paiements de ses factures), ce qui est sorti, et ce qu'il te rapporte.
export default async function PageProjet({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { projets, rentrees, sorties, taux } = await lireProjets()
  const projet = projets.find((p) => p.id === id)
  if (!projet) notFound()
  const b = bilanProjet(projet, rentrees, sorties, taux)
  const siennes = rentrees.filter((r) => r.projet_id === projet.id)
  const sortiesDuProjet = sorties.filter((s) => s.projet_id === projet.id)

  return (
    <>
      <Entete
        retour={{ href: '/projets', label: 'Projets' }}
        titre={projet.nom}
        sous={projet.agence ? 'Ton premier projet : tes factures et tes sorties y vont d’office.' : `Créé le ${dateFr(projet.created_at.slice(0, 10))}.`}
        actions={
          <LienBouton href={`/projets/${projet.id}/renommer`} icone="crayon">
            Renommer
          </LienBouton>
        }
      />
      <Tuiles
        chiffres={[
          { label: 'Rentré', valeur: da(b.rentre), note: `${siennes.length} paiement${siennes.length > 1 ? 's' : ''} de ses factures` },
          { label: 'Sorti', valeur: da(b.sorti), note: b.dollars ? `Dont ${usd(b.dollars)}${b.sansTaux ? ', sans taux du dollar' : ', comptés en DA'}` : `${sortiesDuProjet.length} sortie${sortiesDuProjet.length > 1 ? 's' : ''}` },
          { label: 'Ce qu’il te rapporte', valeur: avecSigne(b.resultat), note: 'Rentré moins sorti', ...(b.resultat < 0 ? { ton: 'alerte' as const } : {}) },
        ]}
      />
      <section className="pile">
        <h2>Ce qui est rentré</h2>
        {siennes.length === 0 ? (
          <p className="sous">Aucun paiement pour l’instant. Choisis ce projet sur une facture : ses paiements viendront ici.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 720 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: 120 }}>
                    Date
                  </th>
                  <th scope="col">Facture</th>
                  <th scope="col">Client</th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                </tr>
              </thead>
              <tbody>
                {siennes.map((r) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(r.date)}</td>
                    <td>
                      <Link href={`/factures/${r.facture_id}`} className="numero">
                        {r.facture_numero}
                      </Link>
                    </td>
                    <td>{r.client_nom}</td>
                    <td className="num fort" style={{ color: 'var(--vert)' }}>
                      + {da(r.montant)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="pile">
        <h2>Ce qui est sorti</h2>
        {sortiesDuProjet.length === 0 ? (
          <p className="sous">Aucune sortie pour l’instant. Choisis ce projet sur une dépense, une pub ou un abonnement payé.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 720 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: 120 }}>
                    Date
                  </th>
                  <th scope="col">Sortie</th>
                  <th scope="col">Payé depuis</th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortiesDuProjet.map((s) => {
                  const enDa = sortieEnDa(s, taux)
                  return (
                    <tr key={s.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{dateFr(s.date)}</td>
                      <td>
                        <div className="deux-lignes">
                          <span className="fort">{s.titre}</span>
                          {s.detail && <span className="petit">{s.detail}</span>}
                        </div>
                      </td>
                      <td>{s.compte_nom}</td>
                      <td className="num">
                        <span className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                          <span className="fort">− {enDeviseCompte(s.montant, s.devise)}</span>
                          {s.devise !== 'DZD' && <span className="petit">{enDa !== null ? da(enDa) : 'Pas de taux'}</span>}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>{taux ? `Les dollars sont comptés au taux de « Mes informations » : 1 $ = ${String(taux).replace('.', ',')} DA.` : 'Saisis le taux du dollar dans « Mes informations » pour compter la pub payée en dollars.'}</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Les versements, les retraits, les achats de devises et « Pour toi » ne vont dans aucun projet : ce sont des passages d’un compte à l’autre.</span>
      </p>
    </>
  )
}
