import { ApercuPdf } from '@/components/ApercuPdf'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EditeurFactureLlc } from '@/components/EditeurFactureLlc'
import { PastilleFacture } from '@/components/pastilles'
import { Entete, Icone, classeBouton } from '@/components/ui'
import { aujourdhui, dateFr, joursEntre } from '@/lib/calculs'
import { lireClientLlc, lireFactureLlc, lireLlc, listerClientsLlc, listerComptesLlc } from '@/lib/donnees-llc'
import { createClient } from '@/lib/supabase/server'
import { listerProjets, projetOuAgence } from '@/lib/donnees-projets'
import { HORS_CA, etatFactureLlc, montantLlc, nomDevise, nomEncaissementLlc, nomPaiement, montantRemiseLlc, numeroSuivant, totalAPayer, totalFacture, totalLigne } from '@/lib/llc'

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

  const [projets, comptesLlc, client] = await Promise.all([listerProjets(), listerComptesLlc(), lireClientLlc(facture.client_id)])
  // Transfert entre les entités (31/12/2026) : le numéro de la facture de l'auto-entreprise d'où elle vient, ou qui la remplace.
  const autres = [facture.vers_ae, facture.de_ae].filter(Boolean) as string[]
  const numeros = new Map<string, string>()
  if (autres.length) {
    const supabase = await createClient()
    const { data } = await supabase.from('factures').select('id,numero').in('id', autres)
    for (const f of (data ?? []) as { id: string; numero: string | null }[]) numeros.set(f.id, f.numero ?? '')
  }
  const transferable = !facture.vers_ae && Boolean(client?.en_ae) && !(facture.avoirs ?? []).length
  const comptes = new Map(comptesLlc.map((c) => [c.id, c.nom]))
  // Le projet de la facture (l'agence d'office), quand il y en a plusieurs.
  const projet = projets.length > 1 ? projets.find((p) => p.id === projetOuAgence(facture.projet_id, projets)) : undefined
  const jour = aujourdhui()
  const { etat, retard, reste } = etatFactureLlc(facture, jour)
  const sousTotal = totalFacture(facture.lignes)
  const remise = montantRemiseLlc(sousTotal, facture.remise_type, facture.remise_valeur)
  const total = totalAPayer(facture)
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
          <>
            <ApercuPdf href={`/llc/factures/${facture.id}/pdf`} nom={`Invoice ${facture.numero}`} />
            {transferable && (
              <Link href={`/llc/factures/${facture.id}/transferer`} className={classeBouton()}>
                <Icone nom="cycle" />
                Transférer vers l’auto-entreprise
              </Link>
            )}
            {reste > 0 && (
              <Link href={`/llc/factures/${facture.id}/paiement`} className={classeBouton('principal')}>
                <Icone nom="plus" />
                Enregistrer un paiement
              </Link>
            )}
          </>
        }
      />
      {facture.vers_ae && (
        <div className="message ok" role="status" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <Icone nom="cycle" />
          <span>Transférée vers l’auto-entreprise : un avoir l’annule ici, ses encaissements l’ont suivie.</span>
          <Link href={`/factures/${facture.vers_ae}`} className="fort" style={{ marginLeft: 'auto' }}>
            Voir la facture {numeros.get(facture.vers_ae) ?? ''}
          </Link>
        </div>
      )}
      {facture.de_ae && (
        <div className="message ok" role="status" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <Icone nom="cycle" />
          <span>Remplace la facture {numeros.get(facture.de_ae) ?? ''} de l’auto-entreprise, annulée par avoir.</span>
          <Link href={`/factures/${facture.de_ae}`} className="fort" style={{ marginLeft: 'auto' }}>
            Voir l’ancienne facture
          </Link>
        </div>
      )}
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
              <Link href={`/llc/projets/${projet.id}`} className="fort">
                {projet.nom}
              </Link>
              <div className="petit">
                <Link href={`/llc/factures/${facture.id}/projet`}>Changer</Link>
              </div>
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
          {remise > 0 && (
            <>
              <div className="cle-valeur">
                <span>Sous-total</span>
                <span>{montantLlc(sousTotal, facture.devise)}</span>
              </div>
              <div className="cle-valeur">
                <span>Remise{facture.remise_type === 'pct' ? ` (${String(facture.remise_valeur).replace('.', ',')} %)` : ''}</span>
                <span>− {montantLlc(remise, facture.devise)}</span>
              </div>
            </>
          )}
          <div className="grand">
            <span>Total</span>
            <span className="chiffre">{montantLlc(total, facture.devise)}</span>
          </div>
        </div>
      </section>
      <section className="pile">
        <h2>Paiements</h2>
        {facture.paiements.length === 0 ? (
          <p className="sous">Aucun paiement pour l’instant.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Payée par</th>
                  <th scope="col">Arrivé sur</th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                  <th scope="col" className="num">
                    Frais
                  </th>
                </tr>
              </thead>
              <tbody>
                {facture.paiements.map((p) => (
                  <tr key={p.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(p.date)}</td>
                    <td>
                      {nomEncaissementLlc(p)}
                      {p.cheque_banque ? `, ${p.cheque_banque}` : ''}
                      {p.justificatif ? (
                        <>
                          {', '}
                          <a href={`/justificatifs/${p.id}?llc=1`} target="_blank" rel="noreferrer">
                            photo
                          </a>
                        </>
                      ) : null}
                    </td>
                    <td>{comptes.get(p.compte_id) ?? <span className="sous">—</span>}</td>
                    <td className="num fort">{montantLlc(p.montant, facture.devise)}</td>
                    <td className="num">{p.frais ? `− ${montantLlc(p.frais, facture.devise)}` : <span className="sous">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="totaux">
          <div>
            <span>Payé</span>
            <span className="chiffre">{montantLlc(facture.paye, facture.devise)}</span>
          </div>
          {(facture.avoir ?? 0) > 0 && (
            <div>
              <span>Avoirs</span>
              <span className="chiffre">− {montantLlc(facture.avoir ?? 0, facture.devise)}</span>
            </div>
          )}
          <div className="grand">
            <span>Reste à payer</span>
            <span className="chiffre">{montantLlc(reste, facture.devise)}</span>
          </div>
        </div>
      </section>
      {(facture.avoirs ?? []).length > 0 && (
        <section className="pile">
          <h2>Avoirs</h2>
          <div className="tableau bloc">
            <table style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th scope="col">Numéro</th>
                  <th scope="col">Date</th>
                  <th scope="col">Motif</th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                </tr>
              </thead>
              <tbody>
                {(facture.avoirs ?? []).map((a) => (
                  <tr key={a.id}>
                    <td>
                      <a href={`/llc/factures/${facture.id}/avoirs/${a.id}/pdf`} target="_blank" rel="noreferrer" className="numero">
                        {a.numero}
                      </a>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(a.date)}</td>
                    <td>{a.motif || <span className="sous">—</span>}</td>
                    <td className="num fort">{montantLlc(a.montant, facture.devise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>La facture part en anglais. {HORS_CA}</span>
      </p>
    </>
  )
}
