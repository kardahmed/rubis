import type { Metadata } from 'next'
import Link from 'next/link'
import { Pastille } from '@/components/pastilles'
import { Entete, Icone, LienBouton, Tuiles, classeBouton } from '@/components/ui'
import { dateFr, parAn, prochainPaiement } from '@/lib/calculs'
import { lireProfil, listerAbonnements, listerClients, listerDepenses, listerFrais } from '@/lib/donnees'
import { jourCourant } from '@/lib/jour'
import { NOMS_CATEGORIES, type Categorie } from '@/lib/releve'
import { supprimerDepense } from './actions'
import { da, enDevise, taux as virgule, usd, versDa } from '@/lib/format'

export const metadata: Metadata = { title: 'Mes frais' }

export default async function MesFrais({ searchParams }: { searchParams: Promise<{ pour?: string | string[] }> }) {
  const { pour } = await searchParams
  const jour = await jourCourant()
  const annee = Number(jour.slice(0, 4))
  const [brut, abonnements, depenses, clients, profil] = await Promise.all([listerFrais(), listerAbonnements(), listerDepenses(annee), listerClients(), lireProfil()])
  // Tes frais en dollars se comptent à ce qu'un dollar te coûte (sans coût saisi : au taux du dollar).
  const taux = profil.cout_dollar ?? profil.taux_dollar
  // Dépenses de l'activité : les retraits et les dépenses personnelles n'en font pas partie.
  const activite = depenses.filter((d) => d.categorie !== 'retrait' && d.categorie !== 'personnel')
  const parCategorie = (['outils', 'publicite', 'banque', 'a_classer'] as Categorie[])
    .map((c) => ({ c, total: depenses.filter((d) => d.categorie === c).reduce((a, d) => a + d.montant, 0), n: depenses.filter((d) => d.categorie === c).length }))
    .filter((x) => x.n)
  const centimes = (m: number) =>
    Number.isInteger(m)
      ? da(m)
      : `${m
          .toFixed(2)
          .replace('.', ',')
          .replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} DA`
  const nomClient = new Map(clients.map((c) => [c.id, c.nom]))
  const tous = brut
    .map((f) => {
      const an = parAn(f)
      return { ...f, prochain: prochainPaiement(f.prochain_paiement, f.rythme, jour), an, anDa: versDa(an, f.devise, taux), montantDa: versDa(f.montant, f.devise, taux) }
    })
    .sort((a, b) => (a.prochain ?? '9999').localeCompare(b.prochain ?? '9999'))

  // Filtre « Pour » : tous, moi, ou un client.
  const choix = typeof pour === 'string' ? pour : ''
  const filtres: [string, string, number][] = [
    ['', 'Tous', tous.length],
    ['moi', 'Moi', tous.filter((f) => !f.client_id).length],
    ...[...new Set(tous.map((f) => f.client_id).filter((c): c is string => !!c))].map(
      (c) => [c, nomClient.get(c) ?? 'Client', tous.filter((f) => f.client_id === c).length] as [string, string, number],
    ),
  ]
  const frais = choix === 'moi' ? tous.filter((f) => !f.client_id) : choix ? tous.filter((f) => f.client_id === choix) : tous

  const enDollars = frais.filter((f) => f.devise === 'USD')
  const totalUsd = enDollars.reduce((s, f) => s + f.an, 0)
  const totalDzd = frais.filter((f) => f.devise === 'DZD').reduce((s, f) => s + f.an, 0)
  // Total en DA : les dollars sont convertis dès que le taux est saisi.
  const totalDa = taux ? totalDzd + Math.round(totalUsd * taux) : null
  const total = (diviseur: number) =>
    totalDa !== null ? da(totalDa / diviseur) : [totalDzd ? da(totalDzd / diviseur) : '', totalUsd ? usd(totalUsd / diviseur) : ''].filter(Boolean).join(' + ') || da(0)
  const premier = frais.find((f) => f.prochain)
  const coutClients = abonnements.reduce((s, a) => s + a.cout, 0)

  return (
    <>
      <Entete
        titre="Mes frais"
        sous={tous.length ? `${tous.length} abonnement${tous.length > 1 ? 's' : ''} à mon nom` : 'Aucun abonnement pour l’instant'}
        actions={
          <LienBouton href="/frais/nouveau" genre="principal" icone="plus">
            Ajouter un abonnement
          </LienBouton>
        }
      />
      <div className="bloc ligne" style={{ padding: '14px 20px', gap: '10px 16px', flexWrap: 'wrap' }}>
        {taux ? (
          <>
            <span className="fort">
              1 $ = {virgule(taux)} DA{profil.cout_dollar ? ', ton coût du dollar' : ''}
            </span>
            <span className="sous">
              {profil.cout_dollar && profil.taux_dollar
                ? `Refacturation aux clients : 1 $ = ${virgule(profil.taux_dollar)} DA, frais de transaction ${virgule(profil.frais_transaction)} %, marge ${virgule(profil.marge_refacturation)} %`
                : `Frais de transaction ${virgule(profil.frais_transaction)} %, marge ${virgule(profil.marge_refacturation)} %`}
            </span>
          </>
        ) : (
          <>
            <span className="fort">Taux du dollar pas encore saisi</span>
            <span className="sous">Les montants en dollars restent en dollars.</span>
          </>
        )}
        <Link href="/mes-informations" className="fort" style={{ marginLeft: 'auto', color: 'var(--rouge-profond)' }}>
          {taux ? 'Modifier dans Mes informations' : 'Saisir le taux'}
        </Link>
      </div>
      {tous.length === 0 ? (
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
              { label: 'Par mois', valeur: total(12), note: totalUsd && totalDa !== null ? `dont ${usd(totalUsd / 12)}` : 'Abonnements annuels lissés sur 12 mois' },
              { label: 'Par an', valeur: total(1), note: totalUsd && totalDa !== null ? `dont ${usd(totalUsd)}` : undefined },
              premier
                ? { label: 'Prochain paiement', valeur: dateFr(premier.prochain), note: `${premier.nom}, ${enDevise(premier.montant, premier.devise)}` }
                : { label: 'Prochain paiement', valeur: 'Aucun', note: 'Aucune date renseignée' },
            ]}
          />
          {filtres.length > 2 && (
            <nav className="onglets controle" aria-label="Filtrer par client">
              {filtres.map(([cle, label, n]) => (
                <Link key={cle || 'tous'} href={cle ? `/frais?pour=${cle}` : '/frais'} aria-current={choix === cle ? 'true' : undefined}>
                  {label}
                  <span>{n}</span>
                </Link>
              ))}
            </nav>
          )}
          <div className="tableau bloc">
            <table style={{ minWidth: 1000 }}>
              <thead>
                <tr>
                  <th scope="col">Abonnement</th>
                  <th scope="col">Pour</th>
                  <th scope="col">Rythme</th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                  <th scope="col" className="num">
                    En DA
                  </th>
                  <th scope="col">Prochain paiement</th>
                  <th scope="col">Renouvellement</th>
                  <th scope="col" aria-label="Noter un paiement" />
                  <th scope="col" aria-label="Modifier l’abonnement" style={{ width: 56 }} />
                </tr>
              </thead>
              <tbody>
                {frais.map((f) => (
                  <tr key={f.id}>
                    <td className="fort">{f.nom}</td>
                    <td>{f.client_id ? <span className="fort">{nomClient.get(f.client_id) ?? 'Client'}</span> : <span className="sous">Moi</span>}</td>
                    <td>
                      <span className="puce fort">{f.rythme === 'annuel' ? 'Annuel' : 'Mensuel'}</span>
                    </td>
                    <td className="num fort">{enDevise(f.montant, f.devise)}</td>
                    <td className="num">{f.devise === 'USD' ? f.montantDa !== null ? da(f.montantDa) : <span className="sous">—</span> : <span className="sous">—</span>}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{f.prochain ? dateFr(f.prochain) : <span className="sous">Non renseigné</span>}</td>
                    <td>
                      {f.renouvellement_auto === null ? (
                        <span className="sous">—</span>
                      ) : f.renouvellement_auto ? (
                        <Pastille genre="ok" icone="coche">
                          Auto
                        </Pastille>
                      ) : (
                        <Pastille genre="attention" icone="demi">
                          Coupé
                        </Pastille>
                      )}
                    </td>
                    <td>
                      <Link href={`/frais/${f.id}/paye`} className={classeBouton('action', 'bas')} aria-label={`Payé : ${f.nom}`}>
                        Payé
                      </Link>
                    </td>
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
                  <td>Total par an</td>
                  <td />
                  <td />
                  <td className="num">{[totalDzd ? da(totalDzd) : '', totalUsd ? usd(totalUsd) : ''].filter(Boolean).join(' + ') || da(0)}</td>
                  <td className="num">{totalDa !== null ? da(totalDa) : ''}</td>
                  <td />
                  <td />
                  <td />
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
