import { ApercuPdf } from '@/components/ApercuPdf'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { deciderDevisLlc, facturerDevisLlc } from '@/app/(app)/llc/devis/actions'
import { EditeurDevisLlc } from '@/components/EditeurDevisLlc'
import { PastilleDevis } from '@/components/pastilles'
import { Entete, Icone, classeBouton } from '@/components/ui'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { lireDevisLlc, lireLlc, listerClientsLlc } from '@/lib/donnees-llc'
import { montantLlc, montantRemiseLlc, nomDevise, numeroDevisSuivant, totalDevisLlc, totalFacture, totalLigne } from '@/lib/llc'

export const metadata: Metadata = { title: 'Devis de la LLC' }

// Un devis de la LLC (31/12/2026) : un brouillon s'ouvre dans l'éditeur ; envoyé, il s'accepte ou se refuse ; accepté, il devient
// une facture en brouillon.
export default async function DevisLlc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const devis = await lireDevisLlc(id)
  if (!devis) notFound()
  if (devis.statut === 'brouillon') {
    const [clients, llc] = await Promise.all([listerClientsLlc(), lireLlc()])
    return <EditeurDevisLlc key={devis.id} devis={devis} clients={clients} prochain={numeroDevisSuivant(llc)} jour={aujourdhui()} />
  }
  const sousTotal = totalFacture(devis.lignes)
  const remise = montantRemiseLlc(sousTotal, devis.remise_type, devis.remise_valeur)
  const total = totalDevisLlc(devis)
  const decision = (valeur: 'accepte' | 'refuse', libelle: string, icone: 'coche' | 'croix', genre?: 'principal') => (
    <form action={deciderDevisLlc}>
      <input type="hidden" name="id" value={devis.id} />
      <input type="hidden" name="decision" value={valeur} />
      <button type="submit" className={classeBouton(genre)}>
        <Icone nom={icone} />
        {libelle}
      </button>
    </form>
  )
  return (
    <>
      <Entete
        retour={{ href: '/llc/devis', label: 'Devis' }}
        titre={`Devis ${devis.numero}`}
        etiquette={<PastilleDevis statut={devis.statut} />}
        sous={`${devis.client_nom}, du ${dateFr(devis.date)}`}
        actions={
          <>
            <ApercuPdf href={`/llc/devis/${devis.id}/pdf`} nom={`Quote ${devis.numero}`} />
            {!devis.facture_id && devis.statut !== 'refuse' && decision('refuse', 'Refusé', 'croix')}
            {!devis.facture_id && devis.statut !== 'accepte' && decision('accepte', 'Accepté', 'coche', devis.statut === 'envoye' ? 'principal' : undefined)}
            {devis.statut === 'accepte' && !devis.facture_id && (
              <form action={facturerDevisLlc}>
                <input type="hidden" name="id" value={devis.id} />
                <button type="submit" className={classeBouton('principal')}>
                  <Icone nom="facture" />
                  Créer la facture
                </button>
              </form>
            )}
            {devis.facture_id && (
              <Link href={`/llc/factures/${devis.facture_id}`} className={classeBouton('principal')}>
                <Icone nom="facture" />
                Voir la facture
              </Link>
            )}
          </>
        }
      />
      <dl className="reperes">
        <div>
          <dt>Client</dt>
          <dd>
            <Link href={`/llc/clients/${devis.client_id}`} className="fort">
              {devis.client_nom}
            </Link>
            {devis.client_pays && <div className="petit">{devis.client_pays}</div>}
          </dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>{dateFr(devis.date)}</dd>
        </div>
        <div>
          <dt>Valable jusqu’au</dt>
          <dd>{dateFr(devis.validite)}</dd>
        </div>
        <div>
          <dt>Devise</dt>
          <dd>{nomDevise(devis.devise)}</dd>
        </div>
      </dl>
      <section className="pile">
        <h2>Lignes</h2>
        {devis.objet && <p className="sous">{devis.objet}</p>}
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
              {devis.lignes.map((l, i) => (
                <tr key={i}>
                  <td>
                    <div className="fort">{l.designation}</div>
                    {l.detail && <div className="petit">{l.detail}</div>}
                  </td>
                  <td className="num">{String(l.quantite).replace('.', ',')}</td>
                  <td className="num">{montantLlc(l.prix, devis.devise)}</td>
                  <td className="num fort">{montantLlc(totalLigne(l), devis.devise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="totaux">
          {remise > 0 && (
            <>
              <div>
                <span>Sous-total</span>
                <span>{montantLlc(sousTotal, devis.devise)}</span>
              </div>
              <div>
                <span>Remise</span>
                <span>− {montantLlc(remise, devis.devise)}</span>
              </div>
            </>
          )}
          <div className="grand">
            <span>Total</span>
            <span className="chiffre">{montantLlc(total, devis.devise)}</span>
          </div>
        </div>
      </section>
    </>
  )
}
