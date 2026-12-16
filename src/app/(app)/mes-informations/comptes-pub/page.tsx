import type { Metadata } from 'next'
import Link from 'next/link'
import { FormCouts } from '@/components/FormCouts'
import { Pastille } from '@/components/pastilles'
import { Entete, LienBouton } from '@/components/ui'
import { nomTrimestre, trimestreDe } from '@/lib/ads'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { listerComptesPub, listerCouts, listerCoutsReels } from '@/lib/donnees'
import { taux } from '@/lib/format'

export const metadata: Metadata = { title: 'Comptes pub et coûts' }

// Mes comptes pub, leur devise, et mes coûts de la période par compte et par objectif.
export default async function ComptesPub() {
  // La date du jour se lit après les données : la page dépend de la personne connectée.
  const comptes = await listerComptesPub()
  const trimestre = trimestreDe(aujourdhui())
  const [couts, reels] = await Promise.all([listerCouts(trimestre), listerCoutsReels(trimestre)])
  // Les comptes d'un client qui paie la pub lui-même se règlent sur sa fiche.
  const miens = comptes.filter((c) => !c.client_id)
  return (
    <>
      <Entete
        retour={{ href: '/mes-informations', label: 'Mes informations' }}
        titre="Comptes pub et coûts"
        sous="Tes comptes, leur devise, et tes coûts par compte et par objectif."
      />
      <section className="pile">
        <div className="ligne entre">
          <h2>Comptes pub</h2>
          <LienBouton href="/comptes-pub/fiche" icone="plus">
            Ajouter un compte
          </LienBouton>
        </div>
        {miens.length === 0 ? (
          <p className="sous">Aucun compte pub pour l’instant. Ajoute tes comptes : chaque campagne en choisit un.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 720 }}>
              <thead>
                <tr>
                  <th scope="col">Compte</th>
                  <th scope="col">Plateforme</th>
                  <th scope="col">Devise</th>
                  <th scope="col">Vers le dollar</th>
                  <th scope="col">État</th>
                </tr>
              </thead>
              <tbody>
                {miens.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link href={`/comptes-pub/fiche?id=${c.id}`} className="fort">
                        {c.nom}
                      </Link>
                    </td>
                    <td>{c.plateforme}</td>
                    <td>{c.devise}</td>
                    <td>{c.taux_dollar ? `${taux(c.taux_dollar)} ${c.devise} pour 1 $` : <span className="sous">—</span>}</td>
                    <td>
                      {c.ferme_le ? (
                        <Pastille genre="discret" icone="croix">
                          Fermé le {dateFr(c.ferme_le)}
                        </Pastille>
                      ) : (
                        <Pastille genre="ok" icone="coche">
                          Actif
                        </Pastille>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="pile">
        <div className="ligne entre">
          <h2>Coûts de la période</h2>
          <span className="sous">{nomTrimestre(trimestre)}</span>
        </div>
        <FormCouts comptes={miens} couts={couts.filter((c) => miens.some((m) => m.id === c.compte_id))} reels={reels} trimestre={trimestre} />
      </section>
      <section className="pile">
        <div className="ligne entre">
          <h2>Repères maison</h2>
          <LienBouton href="/mes-informations/comptes-pub/reperes">Voir mes repères</LienBouton>
        </div>
        <p className="sous">Tes vrais coûts passés, par objectif et par pays, sur tous tes comptes Meta. Ils notent chaque coût de Media buying : bon, normal ou cher.</p>
      </section>
    </>
  )
}
