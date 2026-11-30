import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PastilleFacture } from '@/components/pastilles'
import { Entete, LienBouton, Tuiles, Icone } from '@/components/ui'
import { aujourdhui, dateFr, etatFacture } from '@/lib/calculs'
import { estIdentifiant, lireGroupe, listerClientsDuGroupe, listerFactures } from '@/lib/donnees'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Groupe' }

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

// Fiche d'un groupe : les totaux de toutes ses sociétés, puis leurs factures ensemble.
// Chaque facture reste au nom de sa société ; le groupe sert à retrouver et à totaliser.
export default async function FicheGroupe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!estIdentifiant(id)) notFound()
  const [groupe, societes] = await Promise.all([lireGroupe(id), listerClientsDuGroupe(id)])
  if (!groupe) notFound()
  const brutes = await listerFactures({ clientIds: societes.map((s) => s.id) })

  const jour = aujourdhui()
  const annee = jour.slice(0, 4)
  const factures = brutes.map((f) => ({ ...f, ...etatFacture(f, jour) }))
  const deLAnnee = factures.filter((f) => f.date.startsWith(annee))
  const ouvertes = factures.filter((f) => f.reste > 0)
  const total = (l: { total: number }[]) => l.reduce((a, f) => a + f.total, 0)
  const paye = (l: { paye: number }[]) => l.reduce((a, f) => a + f.paye, 0)
  const reste = (l: { reste: number }[]) => l.reduce((a, f) => a + Math.max(f.reste, 0), 0)

  return (
    <>
      <Entete
        retour={{ href: '/clients', label: 'Clients' }}
        titre={groupe.nom}
        sous={pluriel(societes.length, 'société')}
        actions={
          <>
            <LienBouton href={`/groupes/${groupe.id}/renommer`} icone="crayon">
              Renommer le groupe
            </LienBouton>
            <LienBouton href={`/clients/nouveau?groupe=${groupe.id}`} genre="principal" icone="plus">
              Ajouter une société
            </LienBouton>
          </>
        }
      />
      <Tuiles
        chiffres={[
          { label: `Facturé en ${annee}`, valeur: da(total(deLAnnee)), note: deLAnnee.length ? pluriel(deLAnnee.length, 'facture') : 'Aucune facture cette année' },
          { label: 'Encaissé', valeur: da(paye(factures)), note: 'Toutes années confondues' },
          { label: 'Reste à payer', valeur: da(reste(factures)), note: ouvertes.length ? `${pluriel(ouvertes.length, 'facture')} en attente` : 'Rien en attente' },
        ]}
      />

      <section className="pile">
        <h2>Sociétés</h2>
        <div className="tableau bloc">
          <table style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th scope="col">Société</th>
                <th scope="col">Registre du commerce</th>
                <th scope="col" className="num">Facturé</th>
                <th scope="col" className="num">Encaissé</th>
                <th scope="col" className="num">Reste à payer</th>
              </tr>
            </thead>
            <tbody>
              {societes.map((s) => {
                const siennes = factures.filter((f) => f.client_id === s.id)
                return (
                  <tr key={s.id}>
                    <td>
                      <Link href={`/clients/${s.id}`} className="fort">
                        {s.nom}
                      </Link>
                    </td>
                    <td>{s.rc || <span className="sous">Non renseigné</span>}</td>
                    <td className="num">{da(total(siennes))}</td>
                    <td className="num">{da(paye(siennes))}</td>
                    <td className={reste(siennes) ? 'num fort' : 'num sous'}>{da(reste(siennes))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="pile">
        <h2>Factures du groupe</h2>
        {factures.length === 0 ? (
          <p className="sous">Aucune facture validée pour ce groupe.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 720 }}>
              <thead>
                <tr>
                  <th scope="col">N°</th>
                  <th scope="col">Société</th>
                  <th scope="col">Date</th>
                  <th scope="col" className="num">Montant</th>
                  <th scope="col">État</th>
                </tr>
              </thead>
              <tbody>
                {factures.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <Link href={`/factures/${f.id}`} className="numero">
                        {f.numero}
                      </Link>
                    </td>
                    <td>{f.client_nom}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(f.date)}</td>
                    <td className="num">{da(f.total)}</td>
                    <td>
                      <PastilleFacture etat={f.etat} retard={f.retard} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Chaque facture reste au nom de sa société. Le groupe sert à retrouver et à totaliser.</span>
        </p>
      </section>
    </>
  )
}
