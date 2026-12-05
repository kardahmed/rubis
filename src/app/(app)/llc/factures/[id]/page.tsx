import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EditeurFactureLlc } from '@/components/EditeurFactureLlc'
import { PastilleFacture } from '@/components/pastilles'
import { Entete, Icone, classeBouton } from '@/components/ui'
import { aujourdhui, dateFr, joursEntre } from '@/lib/calculs'
import { lireFactureLlc, lireLlc, listerClientsLlc } from '@/lib/donnees-llc'
import { listerProjets, projetOuAgence } from '@/lib/donnees-projets'
import { HORS_CA, etatFactureLlc, montantLlc, nomDevise, nomPaiement, numeroSuivant, totalFacture, totalLigne } from '@/lib/llc'

export const metadata: Metadata = { title: 'Facture de la LLC' }

export default async function FactureLlc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const facture = await lireFactureLlc(id)
  if (!facture) notFound()

  // Un brouillon s'ouvre dans l'éditeur : tout se modifie jusqu'à la validation.
  if (facture.statut === 'brouillon') {
    const [clients, projets, llc] = await Promise.all([listerClientsLlc(), listerProjets(), lireLlc()])
    return <EditeurFactureLlc key={facture.id} facture={facture} clients={clients} projets={projets} prochain={numeroSuivant(llc)} jour={aujourdhui()} />
  }

  const projets = await listerProjets()
  // Le projet de la facture (l'agence d'office), quand il y en a plusieurs.
  const projet = projets.length > 1 ? projets.find((p) => p.id === projetOuAgence(facture.projet_id, projets)) : undefined
  const jour = aujourdhui()
  const { etat, retard, reste } = etatFactureLlc(facture, jour)
  const total = totalFacture(facture.lignes)
  const dans = joursEntre(jour, facture.echeance)
  const echeance = reste <= 0 ? '' : dans < 0 ? `En retard de ${-dans} jour${dans < -1 ? 's' : ''}` : dans === 0 ? 'Aujourd’hui' : dans === 1 ? 'Demain' : `Dans ${dans} jours`

  return (
    <>
      <Entete
        retour={{ href: '/llc/factures', label: 'Factures' }}
        titre={`Facture ${facture.numero}`}
        etiquette={<PastilleFacture etat={etat} retard={retard} />}
        sous={`${facture.client_nom}, émise le ${dateFr(facture.date)}`}
        actions={
          <a href={`/llc/factures/${facture.id}/pdf`} target="_blank" rel="noreferrer" className={classeBouton()}>
            <Icone nom="telecharger" />
            Télécharger le PDF
          </a>
        }
      />
      <dl className="reperes">
        <div>
          <dt>Client</dt>
          <dd>
            <Link href={`/llc/clients/${facture.client_id}/modifier`} className="fort">
              {facture.client_nom}
            </Link>
            {facture.client_pays && <div className="petit">{facture.client_pays}</div>}
          </dd>
        </div>
        <div>
          <dt>Émise le</dt>
          <dd>{dateFr(facture.date)}</dd>
        </div>
        <div>
          <dt>Échéance</dt>
          <dd>
            {dateFr(facture.echeance)}
            {echeance && (
              <div className="petit fort" style={{ color: dans < 0 ? 'var(--sombre)' : 'var(--ambre)' }}>
                {echeance}
              </div>
            )}
          </dd>
        </div>
        <div>
          <dt>Devise</dt>
          <dd>{nomDevise(facture.devise)}</dd>
        </div>
        <div>
          <dt>Payée par</dt>
          <dd>
            {nomPaiement(facture.paiement)}
            {facture.lien_stripe && (
              <div className="petit">
                <a href={facture.lien_stripe} target="_blank" rel="noreferrer">
                  Lien de paiement
                </a>
              </div>
            )}
          </dd>
        </div>
        {projet && (
          <div>
            <dt>Projet</dt>
            <dd>
              <Link href={`/projets/${projet.id}`} className="fort">
                {projet.nom}
              </Link>
            </dd>
          </div>
        )}
      </dl>

      <section className="pile">
        <h2>Lignes</h2>
        {facture.objet && <p className="sous">{facture.objet}</p>}
        <div className="tableau bloc">
          <table style={{ minWidth: 600 }}>
            <thead>
              <tr>
                <th scope="col">Désignation</th>
                <th scope="col" className="num">
                  Quantité
                </th>
                <th scope="col" className="num">
                  Prix unitaire
                </th>
                <th scope="col" className="num">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {facture.lignes.map((l, i) => (
                <tr key={i}>
                  <td>
                    <div className="deux-lignes">
                      <span className="fort">{l.designation}</span>
                      {l.detail && <span className="petit">{l.detail}</span>}
                    </div>
                  </td>
                  <td className="num">{String(l.quantite).replace('.', ',')}</td>
                  <td className="num">{montantLlc(l.prix, facture.devise)}</td>
                  <td className="num fort">{montantLlc(totalLigne(l), facture.devise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="totaux">
          <div className="grand">
            <span>Total</span>
            <span className="chiffre">{montantLlc(total, facture.devise)}</span>
          </div>
        </div>
      </section>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>La facture part en anglais. {HORS_CA}</span>
      </p>
    </>
  )
}
