import type { Metadata } from 'next'
import Link from 'next/link'
import { Entete, Icone, LienBouton, Tuiles } from '@/components/ui'
import { aujourdhui, dateFr, parAn, prochainPaiement } from '@/lib/calculs'
import { listerAbonnements, listerFrais } from '@/lib/donnees'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Mes frais' }

export default async function MesFrais() {
  const [brut, abonnements] = await Promise.all([listerFrais(), listerAbonnements()])
  const jour = aujourdhui()
  const frais = brut
    .map((f) => ({ ...f, prochain: prochainPaiement(f.prochain_paiement, f.rythme, jour), an: parAn(f) }))
    .sort((a, b) => (a.prochain ?? '9999').localeCompare(b.prochain ?? '9999'))
  const total = frais.reduce((s, f) => s + f.an, 0)
  const premier = frais.find((f) => f.prochain)
  const coutClients = abonnements.reduce((s, a) => s + a.cout, 0)

  return (
    <>
      <Entete
        titre="Mes frais"
        sous={frais.length ? `${frais.length} abonnement${frais.length > 1 ? 's' : ''} à mon nom` : 'Aucun abonnement pour l’instant'}
        actions={
          <LienBouton href="/frais/nouveau" genre="principal" icone="plus">
            Ajouter un abonnement
          </LienBouton>
        }
      />
      {frais.length === 0 ? (
        <div className="bloc vide">
          <p>Ajoute tes propres abonnements (outils, logiciels, nom de domaine) pour voir ce qu’ils te coûtent par mois et par an.</p>
          <LienBouton href="/frais/nouveau" icone="plus">
            Ajouter un abonnement
          </LienBouton>
        </div>
      ) : (
        <>
          <Tuiles
            chiffres={[
              { label: 'Par mois', valeur: da(Math.round(total / 12)), note: 'Abonnements annuels lissés sur 12 mois' },
              { label: 'Par an', valeur: da(total) },
              premier
                ? { label: 'Prochain paiement', valeur: dateFr(premier.prochain), note: `${premier.nom}, ${da(premier.montant)}` }
                : { label: 'Prochain paiement', valeur: 'Aucun', note: 'Aucune date renseignée' },
            ]}
          />
          <div className="tableau bloc">
            <table style={{ minWidth: 720 }}>
              <thead>
                <tr>
                  <th scope="col">Abonnement</th>
                  <th scope="col">Rythme</th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                  <th scope="col">Prochain paiement</th>
                  <th scope="col" className="num">
                    Par an
                  </th>
                  <th scope="col" aria-label="Modifier l’abonnement" style={{ width: 56 }} />
                </tr>
              </thead>
              <tbody>
                {frais.map((f) => (
                  <tr key={f.id}>
                    <td className="fort">{f.nom}</td>
                    <td>
                      <span className="puce fort">{f.rythme === 'annuel' ? 'Annuel' : 'Mensuel'}</span>
                    </td>
                    <td className="num">{da(f.montant)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{f.prochain ? dateFr(f.prochain) : <span className="sous">Non renseigné</span>}</td>
                    <td className="num">{da(f.an)}</td>
                    <td>
                      <Link href={`/frais/${f.id}`} className="ouvrir" aria-label={`Modifier ${f.nom}`}>
                        <Icone nom="droite" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td />
                  <td />
                  <td />
                  <td className="num">{da(total)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
      <p className="note" style={{ maxWidth: '76ch' }}>
        Les abonnements payés pour les clients (hébergement, noms de domaine, boîtes mail) sont suivis dans{' '}
        <Link href="/abonnements" className="fort" style={{ color: 'var(--rouge-profond)' }}>
          Abonnements
        </Link>
        . Ils me coûtent {da(coutClients)} par an.
      </p>
    </>
  )
}
