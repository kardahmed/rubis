import type { Metadata } from 'next'
import Link from 'next/link'
import { Entete, Icone, LienBouton, Tuiles } from '@/components/ui'
import { aujourdhui, dateFr, parAn, prochainPaiement } from '@/lib/calculs'
import { listerAbonnements, listerDepenses, listerFrais } from '@/lib/donnees'
import { jourCourant } from '@/lib/jour'
import { NOMS_CATEGORIES, type Categorie } from '@/lib/releve'
import { supprimerDepense } from './actions'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Mes frais' }

export default async function MesFrais() {
  const jour = await jourCourant()
  const annee = Number(jour.slice(0, 4))
  const [brut, abonnements, depenses] = await Promise.all([listerFrais(), listerAbonnements(), listerDepenses(annee)])
  // Dépenses de l'activité : les retraits et les dépenses personnelles n'en font pas partie.
  const activite = depenses.filter((d) => d.categorie !== 'retrait' && d.categorie !== 'personnel')
  const parCategorie = (['outils', 'publicite', 'banque', 'a_classer'] as Categorie[])
    .map((c) => ({ c, total: depenses.filter((d) => d.categorie === c).reduce((a, d) => a + d.montant, 0), n: depenses.filter((d) => d.categorie === c).length }))
    .filter((x) => x.n)
  const centimes = (m: number) => (Number.isInteger(m) ? da(m) : `${m.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} DA`)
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
      <section className="pile">
        <div className="ligne" style={{ justifyContent: 'space-between' }}>
          <h2>Dépenses réelles en {annee}</h2>
          <LienBouton href="/factures/releve" icone="televerser">
            Importer un relevé
          </LienBouton>
        </div>
        {depenses.length === 0 ? (
          <p className="sous">Aucune dépense pour l’instant. Importe ton relevé bancaire : Rubis range tes frais par catégorie.</p>
        ) : (
          <>
            <div className="pile" style={{ gap: 8, maxWidth: 520 }}>
              <div className="cle-valeur fort">
                <span>Total des frais de l’activité</span>
                <span>{centimes(activite.reduce((a, d) => a + d.montant, 0))}</span>
              </div>
              {parCategorie.map((x) => (
                <div key={x.c} className="cle-valeur">
                  <span>
                    {NOMS_CATEGORIES[x.c]} <span className="sous">({x.n})</span>
                  </span>
                  <span>{centimes(x.total)}</span>
                </div>
              ))}
            </div>
            <div className="tableau bloc">
              <table style={{ minWidth: 720 }}>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Sur le relevé</th>
                    <th scope="col">Catégorie</th>
                    <th scope="col" className="num">
                      Montant
                    </th>
                    <th scope="col" aria-label="Retirer" style={{ width: 56 }} />
                  </tr>
                </thead>
                <tbody>
                  {depenses.slice(0, 100).map((d) => (
                    <tr key={d.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{dateFr(d.date)}</td>
                      <td>
                        <div className="deux-lignes">
                          <span>{d.libelle}</span>
                          {d.marchand && <span className="petit">{d.marchand}</span>}
                        </div>
                      </td>
                      <td>
                        <span className="puce">{NOMS_CATEGORIES[d.categorie as Categorie] ?? d.categorie}</span>
                      </td>
                      <td className="num">{centimes(d.montant)}</td>
                      <td>
                        <form action={supprimerDepense}>
                          <input type="hidden" name="id" value={d.id} />
                          <button type="submit" className="btn-icone" aria-label={`Retirer ${d.libelle}`}>
                            <Icone nom="croix" />
                          </button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {depenses.length > 100 && <p className="petit">Les 100 dernières dépenses sont affichées.</p>}
          </>
        )}
      </section>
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
