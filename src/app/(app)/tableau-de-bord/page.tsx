import type { Metadata } from 'next'
import Link from 'next/link'
import { ParMode } from '@/components/Encaissements'
import { listerBudgetsAOuvrir } from '@/lib/donnees-budgets-ads'
import { ChoixDates } from '@/components/ChoixDates'
import { listerEncaissementsAE } from '@/lib/donnees-encaissements'
import { listerEncaissementsLlc } from '@/lib/donnees-llc'
import { MOYENS_AE, MOYENS_LLC, cartesMoyens, dansPeriode } from '@/lib/encaissements'
import { montantLlc } from '@/lib/llc'
import { paramsPeriode, periodeDe } from '@/lib/periodes'
import { Installer } from '@/components/Installer'
import { PastilleEcheance, PastilleFacture } from '@/components/pastilles'
import { Entete, Icone, LienBouton, Tuiles, classeBouton } from '@/components/ui'
import { MOIS_COURTS, dateFr, dateLongue, etatFacture, joursEntre, nomMois } from '@/lib/calculs'
import { lireCaisse } from '@/lib/caisse'
import { lireProfil, listerAbonnements, listerClients, listerFactures, listerPaiements } from '@/lib/donnees'
import { impot } from '@/lib/fiscal'
import { da } from '@/lib/format'
import { jourCourant } from '@/lib/jour'

export const metadata: Metadata = { title: 'Tableau de bord' }

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
// Valeur d'une barre, en milliers de DA : 254,5
const milliers = (v: number) => String(Math.round(v / 100) / 10).replace('.', ',')

const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''

export default async function TableauDeBord({ searchParams }: { searchParams: Promise<{ periode?: string | string[]; du?: string | string[]; au?: string | string[] }> }) {
  const [jour, sp] = await Promise.all([jourCourant(), searchParams])
  const annee = jour.slice(0, 4)
  // Les encaissements par moyen (30/12/2026) : ce mois-ci sans choix ; « Maximum » s'écrit periode=max.
  const periode = periodeDe(un(sp.periode) === 'max' ? '' : un(sp.periode) || (un(sp.du) ? '' : 'mois'), un(sp.du), un(sp.au), jour)
  const [encAE, encLlc] = await Promise.all([listerEncaissementsAE().catch(() => []), listerEncaissementsLlc().catch(() => [])])
  const llcPeriode = encLlc.filter((p) => dansPeriode(p.date, periode))
  const devisesLlc = (['USD', 'EUR'] as const).filter((d) => d === 'USD' || llcPeriode.some((p) => p.devise === d))
  const [factures, paiements, abonnements, profil, caisse, clients, aOuvrir] = await Promise.all([
    listerFactures(),
    listerPaiements(`${annee}-01-01`, `${annee}-12-31`),
    listerAbonnements(),
    lireProfil(),
    lireCaisse(jour.slice(0, 7)),
    listerClients(),
    // Les budgets ads payés dans une facture et jamais ouverts (audit du 30/12/2026) : à ne pas oublier.
    listerBudgetsAOuvrir().catch(() => []),
  ])
  const emails = new Map(clients.map((c) => [c.id, c.email]))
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

  const ifu = impot(encaisse, profil.ifu_taux, profil.ifu_minimum)
  const relance = (f: (typeof ouvertes)[number]) => {
    const email = emails.get(f.client_id) ?? ''
    const sujet = `Facture ${f.numero ?? ''}`
    const corps = `Bonjour,\n\nLa facture ${f.numero ?? ''} de ${da(f.total)}, arrivée à échéance le ${dateFr(f.echeance)}, reste à régler : ${da(f.reste)}.\n\nMerci d’avance.\n`
    return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`
  }

  return (
    <>
      <Installer />
      <Entete
        titre="Tableau de bord"
        sous={dateLongue(jour)}
        actions={
          <>
            <LienBouton href="/tresorerie/caisse">Point de caisse du mois</LienBouton>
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
          {
            label: 'En retard',
            valeur: da(somme(enRetard)),
            note: pluriel(enRetard.length, 'facture'),
            ...(enRetard.length ? { ton: 'alerte' as const, icone: 'alerte' as const } : {}),
          },
          {
            label: 'Échéances à venir',
            valeur: da(aVenir.reduce((a, x) => a + x.prix, 0)),
            note: `${pluriel(new Set(aVenir.map((a) => a.client_id)).size, 'client')} dans les ${alerte} jours`,
          },
          ...(aOuvrir.length
            ? [
                {
                  label: 'Budgets ads à ouvrir',
                  valeur: da(aOuvrir.reduce((t, a) => t + a.budget, 0)),
                  note: [...new Set(aOuvrir.map((a) => a.client_nom))].join(', '),
                  ton: 'alerte' as const,
                  icone: 'alerte' as const,
                  href: `/clients/${aOuvrir[0].client_id}`,
                },
              ]
            : []),
        ]}
      />

      <Tuiles
        chiffres={[
          { label: 'Chiffre d’affaires encaissé', valeur: da(encaisse), note: 'depuis janvier' },
          { label: 'IFU à mettre de côté', valeur: da(Math.max(0, ifu.du - caisse.impotsAnnee)), note: `${String(profil.ifu_taux).replace('.', ',')} % de l’encaissé, minimum ${da(profil.ifu_minimum)}` },
          { label: 'Sadaka de l’année', valeur: da(caisse.sadakaAnnee), note: 'Rémunération de la banque, en DA' },
          { label: 'Capital de l’agence', valeur: da(caisse.capitalFin), note: 'Après ce que tu as pris pour toi' },
        ]}
      />

      <section className="pile" style={{ gap: 12 }}>
        <div className="ligne entre" style={{ flexWrap: 'wrap', gap: 12 }}>
          <h2>Encaissements</h2>
          <ChoixDates chemin="/tableau-de-bord" autres="" cle={periode.cle} du={periode.depuis} au={periode.jusqua} jour={jour} defaut />
        </div>
        <span className="fort">Auto-entreprise</span>
        <Tuiles
          chiffres={cartesMoyens(
            encAE.filter((p) => dansPeriode(p.date, periode)),
            MOYENS_AE,
            da,
            (m) => `/factures/paiements?mode=${m}${periode.cle ? `&${new URLSearchParams(paramsPeriode(periode)).toString()}` : ''}`,
          )}
        />
        {devisesLlc.map((d) => (
          <div key={d} className="pile" style={{ gap: 12 }}>
            <span className="fort">LLC, {d === 'EUR' ? 'en euros' : 'en dollars'}</span>
            <Tuiles
              chiffres={cartesMoyens(
                llcPeriode.filter((p) => p.devise === d),
                MOYENS_LLC,
                (n) => montantLlc(n, d),
                (m) => `/llc/factures/paiements?mode=${m}&devise=${d}${periode.cle ? `&${new URLSearchParams(paramsPeriode(periode)).toString()}` : ''}`,
              )}
            />
          </div>
        ))}
      </section>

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
                        <div className="ligne" style={{ gap: 8, flexWrap: 'nowrap' }}>
                          <Link href={`/factures/${f.id}/paiement`} className={classeBouton('action', 'bas')}>
                            Paiement reçu
                          </Link>
                          {f.etat === 'retard' && (
                            <a href={relance(f)} className={classeBouton('secondaire', 'bas')} title="Prépare le message dans ta messagerie : rien ne part sans toi">
                              <Icone nom="envoi" />
                              Relancer
                            </a>
                          )}
                        </div>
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
                    <Link href={`/abonnements/refacturer?ids=${a.id}`} className={classeBouton('action', 'bas')}>
                      Refacturer
                    </Link>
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
              <h2>Encaissé en {annee}</h2>
              <Link href="/fiscalite">Voir la fiscalité</Link>
            </div>
            <p className="note">Sur un compte ou en main.</p>
          </div>
          <div className="chiffre-moyen">{da(encaisse)}</div>
          <ParMode paiements={paiements} />
        </section>
      </div>
    </>
  )
}
