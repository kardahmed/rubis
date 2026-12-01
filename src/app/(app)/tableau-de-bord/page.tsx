import type { Metadata } from 'next'
import Link from 'next/link'
import { ParMode } from '@/components/Encaissements'
import { Installer } from '@/components/Installer'
import { PastilleEcheance, PastilleFacture } from '@/components/pastilles'
import { Entete, LienBouton, Tuiles, classeBouton } from '@/components/ui'
import { MOIS_COURTS, dateFr, dateLongue, etatFacture, joursEntre, nomMois } from '@/lib/calculs'
import { lireProfil, listerAbonnements, listerFactures, listerPaiements } from '@/lib/donnees'
import { da } from '@/lib/format'
import { jourCourant } from '@/lib/jour'
import { facturerAbonnement } from '../abonnements/actions'

export const metadata: Metadata = { title: 'Tableau de bord' }

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
// Valeur d'une barre, en milliers de DA : 254,5
const milliers = (v: number) => String(Math.round(v / 100) / 10).replace('.', ',')

export default async function TableauDeBord() {
  const jour = await jourCourant()
  const annee = jour.slice(0, 4)
  const [factures, paiements, abonnements, profil] = await Promise.all([
    listerFactures(),
    listerPaiements(`${annee}-01-01`, `${annee}-12-31`),
    listerAbonnements(),
    lireProfil(),
  ])
  const alerte = profil.alerte_jours

  const ouvertes = factures
    .filter((f) => f.reste > 0)
    .map((f) => ({ ...f, ...etatFacture(f, jour) }))
    .sort((a, b) => b.retard - a.retard || a.echeance.localeCompare(b.echeance))
  const enRetard = ouvertes.filter((f) => f.etat === 'retard')
  const somme = (liste: { reste: number }[]) => liste.reduce((a, f) => a + f.reste, 0)

  const echeances = abonnements.map((a) => ({ ...a, dans: joursEntre(jour, a.echeance) })).filter((a) => a.dans <= alerte)
  const aVenir = echeances.filter((a) => a.dans >= 0)

  const parMois = Array.from({ length: 12 }, (_, i) => {
    const mois = `${annee}-${String(i + 1).padStart(2, '0')}`
    return paiements.filter((p) => p.date.startsWith(mois)).reduce((a, p) => a + p.montant, 0)
  })
  const max = Math.max(...parMois, 1)
  const moisCourant = Number(jour.slice(5, 7)) - 1
  const meilleur = parMois.indexOf(Math.max(...parMois))
  const encaisse = parMois.reduce((a, v) => a + v, 0)
  // Chèques reçus ou déposés, pas encore apparus sur le compte.
  const cheques = paiements.filter((p) => p.cheque_statut === 'recu' || p.cheque_statut === 'depose')

  return (
    <>
      <Installer />
      <Entete
        titre="Tableau de bord"
        sous={dateLongue(jour)}
        actions={
          <>
            <LienBouton href="/factures/nouvelle" icone="plus">
              Nouvelle facture
            </LienBouton>
            <LienBouton href="/devis/nouveau" genre="principal" icone="plus">
              Nouveau devis
            </LienBouton>
          </>
        }
      />
      <Tuiles
        chiffres={[
          { label: `Encaissé en ${nomMois(jour)}`, valeur: da(parMois[moisCourant]), note: `${da(encaisse)} depuis janvier` },
          { label: 'À encaisser', valeur: da(somme(ouvertes)), note: pluriel(ouvertes.length, 'facture') },
          { label: 'En retard', valeur: da(somme(enRetard)), note: pluriel(enRetard.length, 'facture'), ...(enRetard.length ? { ton: 'alerte' as const, icone: 'alerte' as const } : {}) },
          {
            label: 'Échéances à venir',
            valeur: da(aVenir.reduce((a, x) => a + x.prix, 0)),
            note: `${pluriel(new Set(aVenir.map((a) => a.client_id)).size, 'client')} dans les ${alerte} jours`,
          },
        ]}
      />

      {cheques.length > 0 && (
        <section className="pile">
          <h2>Chèques à suivre</h2>
          <div className="liste bloc">
            {cheques.map((p) => (
              <Link key={p.id} href={`/factures/${p.facture_id}`} className="ligne entre" style={{ padding: '10px 0', flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                <span className="deux-lignes">
                  <span className="fort">{p.client_nom}</span>
                  <span className="petit">
                    {p.facture_numero}
                    {p.cheque_numero ? `, chèque n° ${p.cheque_numero}` : ''}
                  </span>
                </span>
                <span className="deux-lignes" style={{ alignItems: 'flex-end', textAlign: 'right', flex: 'none' }}>
                  <span className="fort">{da(p.montant)}</span>
                  <span className="petit">{p.cheque_statut === 'depose' ? `Déposé le ${dateFr(p.depot_date ?? p.date)}` : `Reçu le ${dateFr(p.date)}, à déposer`}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="colonnes">
        <section className="large-col">
          <div className="titre-lien">
            <h2>À encaisser</h2>
            <Link href="/factures">Toutes les factures</Link>
          </div>
          {ouvertes.length === 0 ? (
            <p className="sous">Aucune facture en attente de paiement.</p>
          ) : (
            <div className="tableau bloc">
              <table style={{ minWidth: 620 }}>
                <thead>
                  <tr>
                    <th scope="col">Facture</th>
                    <th scope="col" className="num">
                      Reste à payer
                    </th>
                    <th scope="col">État</th>
                    <th scope="col" aria-label="Enregistrer un paiement" />
                  </tr>
                </thead>
                <tbody>
                  {ouvertes.slice(0, 8).map((f) => (
                    <tr key={f.id}>
                      <td>
                        <Link href={`/factures/${f.id}`} className="deux-lignes">
                          <span className="fort">{f.client_nom}</span>
                          <span className="petit" style={{ fontVariantNumeric: 'tabular-nums' }}>
                            {f.numero}, échéance le {dateFr(f.echeance).slice(0, 5)}
                          </span>
                        </Link>
                      </td>
                      <td className="num" style={{ fontWeight: 700 }}>
                        {da(f.reste)}
                      </td>
                      <td>
                        <PastilleFacture etat={f.etat} retard={f.retard} />
                      </td>
                      <td>
                        <Link href={`/factures/${f.id}/paiement`} className={classeBouton('action', 'bas')}>
                          Paiement reçu
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="etroite-col">
          <div className="titre-lien">
            <h2>Échéances annuelles</h2>
            <Link href="/abonnements">Tous les abonnements</Link>
          </div>
          {echeances.length === 0 ? (
            <p className="sous">Aucune échéance dans les {alerte} jours.</p>
          ) : (
            <div className="liste blocs bloc">
              {echeances.map((a) => (
                <div key={a.id}>
                  <div className="cle-valeur">
                    <span className="fort">{a.client_nom}</span>
                    <span style={{ fontWeight: 700 }}>{da(a.prix)}</span>
                  </div>
                  <div className="petit" style={{ fontSize: 14 }}>
                    {a.elements.map((e) => e.nom).join(', ')}. Échéance le {dateFr(a.echeance)}.
                  </div>
                  <div className="ligne entre" style={{ gap: 10 }}>
                    <PastilleEcheance dans={a.dans} alerte={alerte} />
                    <form action={facturerAbonnement}>
                      <input type="hidden" name="id" value={a.id} />
                      <button type="submit" className={classeBouton('action', 'bas')}>
                        Facturer
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="colonnes">
        <section className="large-col">
          <div className="titre-lien">
            <h2>Encaissé par mois en {annee}</h2>
            <span className="petit">En milliers de DA</span>
          </div>
          {encaisse === 0 ? (
            <p className="sous">Aucun encaissement en {annee} pour l’instant. Le graphique se remplit au premier paiement reçu.</p>
          ) : (
            <div
              className="barres"
              role="img"
              aria-label={`Encaissé par mois en ${annee}, en milliers de dinars. Le mois le plus fort est ${nomMois(`${annee}-${String(meilleur + 1).padStart(2, '0')}-01`)} avec ${milliers(parMois[meilleur])}.`}
            >
              {parMois.map((v, i) => (
                <div key={i} className={i === moisCourant ? 'ce-mois' : undefined}>
                  <span>{v ? milliers(v) : ''}</span>
                  <span className="barre-mois" style={{ height: Math.max(2, Math.round((v / max) * 150)) }} />
                  <span className="mois">
                    <span>{MOIS_COURTS[i]}</span>
                    <span aria-hidden="true">{MOIS_COURTS[i][0].toUpperCase()}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="etroite-col" style={{ gap: 14 }}>
          <div className="pile" style={{ gap: 4 }}>
            <div className="titre-lien">
              <h2>À déclarer en {annee}</h2>
              <Link href="/fiscalite">Voir la fiscalité</Link>
            </div>
            <p className="note">Tous les paiements reçus sont comptés, espèces comprises.</p>
          </div>
          <div className="chiffre-moyen">{da(encaisse)}</div>
          <ParMode paiements={paiements} />
        </section>
      </div>
    </>
  )
}
