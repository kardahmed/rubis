import { ApercuPdf } from '@/components/ApercuPdf'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BoutonPartager } from '@/components/BoutonPartager'
import { EditeurFacture } from '@/components/EditeurFacture'
import { FraisFacture, RapporteFacture } from '@/components/FraisFacture'
import { PastilleFacture } from '@/components/pastilles'
import { SuiviCheque } from '@/components/SuiviCheque'
import { Entete, Icone, classeBouton } from '@/components/ui'
import { aujourdhui, dateFr, ecrireQuantite, ecrireRemise, etatFacture, joursEntre, totaux } from '@/lib/calculs'
import { lireClient, lireDerniersPrix, lireDevis, lireFacture, lireProfil, listerClients, listerServices, reperesValidation } from '@/lib/donnees'
import { listerProjets, projetOuAgence } from '@/lib/donnees-projets'
import { lireFraisFacture } from '@/lib/donnees-tresorerie'
import { da } from '@/lib/format'
import { MODES, PREUVES } from '@/lib/modes'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Facture' }

export default async function FicheFacture({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [facture, profil] = await Promise.all([lireFacture(id), lireProfil()])
  if (!facture) notFound()

  // Un brouillon s'ouvre dans l'éditeur : tout se modifie jusqu'à la validation.
  if (facture.statut === 'brouillon') {
    const [clients, services, devis, reperes, projets, derniersPrix] = await Promise.all([
      listerClients(),
      listerServices(),
      facture.devis_id ? lireDevis(facture.devis_id) : Promise.resolve(null),
      reperesValidation(profil),
      listerProjets(),
      lireDerniersPrix(),
    ])
    const profilBrouillon = profil
    return (
      <EditeurFacture
        key={facture.id}
        facture={facture}
        clients={clients}
        services={services}
        derniersPrix={derniersPrix}
        defauts={{
          delai_jours: profilBrouillon.delai_jours,
          mention_tva: profilBrouillon.mention_tva,
        }}
        jour={aujourdhui()}
        prochainNumero={`${profilBrouillon.prefixe_facture}${String(profilBrouillon.prochain_facture).padStart(3, '0')}`}
        totalDevis={devis?.total}
        projets={projets}
        reperes={reperes}
      />
    )
  }

  const supabase = await createClient()
  const [client, projets, frais, remplacement] = await Promise.all([
    lireClient(facture.client_id),
    listerProjets(),
    lireFraisFacture(facture.id),
    // Corriger : la facture qui remplace celle-ci, ou celle qu'elle remplace.
    supabase.from('factures').select('id,numero,remplacee_par').or(`id.eq.${facture.id},remplacee_par.eq.${facture.id}`),
  ])
  // Transfert entre les entités (31/12/2026) : la facture de la LLC qui la remplace, ou celle qu'elle remplace.
  const { data: croisement } = await supabase.from('factures').select('vers_llc,de_llc').eq('id', facture.id).maybeSingle()
  const versLlc = (croisement as { vers_llc: string | null; de_llc: string | null } | null)?.vers_llc ?? null
  const deLlc = (croisement as { vers_llc: string | null; de_llc: string | null } | null)?.de_llc ?? null
  const numerosLlc = new Map<string, string>()
  if (versLlc || deLlc) {
    const { data } = await supabase.from('llc_factures').select('id,numero').in('id', [versLlc, deLlc].filter(Boolean) as string[])
    for (const f of (data ?? []) as { id: string; numero: string | null }[]) numerosLlc.set(f.id, f.numero ?? '')
  }
  const liens = (remplacement.data ?? []) as { id: string; numero: string | null; remplacee_par: string | null }[]
  const remplaceePar = liens.find((f) => f.id === facture.id)?.remplacee_par ?? null
  const nouvelle = remplaceePar ? (await supabase.from('factures').select('id,numero').eq('id', remplaceePar).maybeSingle()).data : null
  const ancienne = liens.find((f) => f.remplacee_par === facture.id) ?? null
  // Ce que le client a payé (sans les chèques rejetés), pour ce que la facture rapporte une fois ses frais ôtés.
  const payeClient = facture.paiements.filter((p) => p.cheque_statut !== 'rejete').reduce((a, p) => a + p.montant, 0)
  // Le projet de la facture (l'agence d'office), quand il y en a plusieurs.
  const projet = projets.length > 1 ? projets.find((p) => p.id === projetOuAgence(facture.projet_id, projets)) : undefined

  const jour = aujourdhui()
  const { etat, retard } = etatFacture(facture, jour)
  const t = totaux(facture.lignes)
  // Remise sur le total : le total de la facture est déjà après elle.
  const remiseTotal = Number(facture.remise_globale ?? 0)
  const aPayer = facture.total
  const regle = facture.paye
  // Chèques reçus ou déposés, pas encore apparus sur le compte.
  const enAttente = facture.paiements.filter((p) => p.cheque_statut === 'recu' || p.cheque_statut === 'depose').reduce((a, p) => a + p.montant, 0)
  const pct = aPayer - facture.avoir > 0 ? Math.round((regle / (aPayer - facture.avoir)) * 100) : 0
  const dans = joursEntre(jour, facture.echeance)
  const echeance =
    facture.reste <= 0 ? '' : dans < 0 ? `En retard de ${-dans} jour${dans < -1 ? 's' : ''}` : dans === 0 ? 'Aujourd’hui' : dans === 1 ? 'Demain' : `Dans ${dans} jours`
  const paiement = (
    <Link href={`/factures/${facture.id}/paiement`} className={classeBouton('principal')}>
      <Icone nom="plus" />
      Enregistrer un paiement
    </Link>
  )

  return (
    <>
      <Entete
        retour={{ href: '/factures', label: 'Factures' }}
        titre={`Facture ${facture.numero}`}
        etiquette={<PastilleFacture etat={etat} retard={retard} />}
        sous={
          <>
            {facture.client_nom}, émise le {dateFr(facture.date)}
            {nouvelle && (
              <>
                {' · remplacée par '}
                <Link href={`/factures/${nouvelle.id}`}>{nouvelle.numero}</Link>
              </>
            )}
            {ancienne && (
              <>
                {' · corrige '}
                <Link href={`/factures/${ancienne.id}`}>{ancienne.numero}</Link>
              </>
            )}
            {versLlc && (
              <>
                {' · transférée vers la LLC : '}
                <Link href={`/llc/factures/${versLlc}`}>{numerosLlc.get(versLlc)}</Link>
              </>
            )}
            {deLlc && (
              <>
                {' · remplace la facture de la LLC '}
                <Link href={`/llc/factures/${deLlc}`}>{numerosLlc.get(deLlc)}</Link>
              </>
            )}
          </>
        }
        actions={
          <>
            <BoutonPartager
              href={`/factures/${facture.id}/pdf`}
              nom={`Facture ${facture.numero}`}
              texte={`Facture ${facture.numero}, ${facture.client_nom} : ${da(aPayer)}.`}
            />
            <ApercuPdf href={`/factures/${facture.id}/pdf`} nom={`Facture ${facture.numero}`} />
            {!remplaceePar && !versLlc && facture.avoir === 0 && client?.en_llc && (
              <Link href={`/factures/${facture.id}/transferer`} className={classeBouton()}>
                <Icone nom="cycle" />
                Transférer vers la LLC
              </Link>
            )}
            {!remplaceePar && !versLlc && facture.avoir < facture.total && (
              <Link href={`/factures/${facture.id}/corriger`} className={classeBouton()}>
                <Icone nom="crayon" />
                Corriger
              </Link>
            )}
            {facture.reste > 0 && (
              <Link href={`/factures/${facture.id}/avoir`} className={classeBouton()}>
                <Icone nom="croix" />
                Faire un avoir
              </Link>
            )}
            {facture.reste > 0 && paiement}
          </>
        }
      />
      <div className="colonnes">
        <div className="principal-col">
          <dl className="reperes">
            <div>
              <dt>Client</dt>
              <dd>
                <Link href={`/clients/${facture.client_id}`} className="fort">
                  {facture.client_nom}
                </Link>
                {client && <div className="petit">{[client.contact, client.adresse].filter(Boolean).join(', ')}</div>}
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
                  <div
                    className="petit fort"
                    style={{
                      color: dans < 0 ? 'var(--sombre)' : 'var(--ambre)',
                    }}
                  >
                    {echeance}
                  </div>
                )}
              </dd>
            </div>
            {facture.mode_paiement && (
              <div>
                <dt>Mode de paiement</dt>
                <dd>{MODES[facture.mode_paiement]}</dd>
              </div>
            )}
            {projet && (
              <div>
                <dt>Projet</dt>
                <dd>
                  <Link href={`/projets/${projet.id}`} className="fort">
                    {projet.nom}
                  </Link>
                  <div className="petit">
                    <Link href={`/factures/${facture.id}/projet`}>Changer</Link>
                  </div>
                </dd>
              </div>
            )}
            {facture.devis_id && (
              <div>
                <dt>Devis d’origine</dt>
                <dd>
                  <Link href={`/devis/${facture.devis_id}`} className="numero">
                    {facture.devis_numero}
                  </Link>
                  {(facture.tranches ?? 1) > 1 && (
                    <div className="petit">
                      Tranche {facture.tranche} sur {facture.tranches}
                    </div>
                  )}
                </dd>
              </div>
            )}
          </dl>

          <section className="pile">
            <h2>Lignes</h2>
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
                      Remise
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
                          {l.description && <span className="petit">{l.description}</span>}
                        </div>
                      </td>
                      <td className="num">{ecrireQuantite(l.quantite, l.unite)}</td>
                      <td className="num">{da(l.prix_unitaire)}</td>
                      <td className={l.remise ? 'num' : 'num sous'}>
                        {l.remise ? `${ecrireRemise(l.remise_type, l.remise_valeur)}${l.remise_type === 'da' ? ' DA' : ''}` : 'Aucune'}
                      </td>
                      <td className="num fort">{da(l.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="totaux">
              {remiseTotal > 0 && (
                <>
                  <div>
                    <span>Sous-total</span>
                    <span className="chiffre">{da(t.total)}</span>
                  </div>
                  <div>
                    <span>Remise sur le total</span>
                    <span className="chiffre">− {da(remiseTotal)}</span>
                  </div>
                </>
              )}
              <div>
                <span>Total</span>
                <span className="chiffre">{da(facture.total)}</span>
              </div>
              <div className="trait" />
              <div className="grand">
                <span>Total à payer</span>
                <span className="chiffre">{da(aPayer)}</span>
              </div>
              <div className="petit" style={{ textAlign: 'right' }}>
                TVA non applicable
              </div>
            </div>
          </section>

          <section className="pile">
            <h2>Paiements reçus</h2>
            {facture.paiements.length === 0 ? (
              <p className="sous">Aucun paiement enregistré pour l’instant.</p>
            ) : (
              <div className="tableau bloc">
                <table style={{ minWidth: 620 }}>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Paiement</th>
                      <th scope="col">Mode</th>
                      <th scope="col" className="num">
                        Montant
                      </th>
                      <th scope="col">Justificatif</th>
                    </tr>
                  </thead>
                  <tbody>
                    {facture.paiements.map((p) => (
                      <tr key={p.id} className={p.cheque_statut === 'rejete' ? 'rejete' : undefined}>
                        <td style={{ whiteSpace: 'nowrap' }}>{dateFr(p.date)}</td>
                        <td>
                          <div className="deux-lignes">
                            <span>{p.libelle || 'Paiement'}</span>
                            {p.mode === 'cheque' && (p.cheque_numero || p.cheque_banque) && (
                              <span className="petit">{[p.cheque_numero && `n° ${p.cheque_numero}`, p.cheque_banque].filter(Boolean).join(', ')}</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className="puce fort">{MODES[p.mode]}</span>
                        </td>
                        <td className="num">{da(p.montant)}</td>
                        <td>
                          {p.justificatif ? (
                            <a href={`/justificatifs/${p.id}`} target="_blank" rel="noreferrer" className="lien-action">
                              <Icone nom="image" taille={16} />
                              {PREUVES[p.mode]}
                            </a>
                          ) : (
                            <Link href={`/paiements/${p.id}/justificatif`} className={classeBouton('secondaire', 'bas')}>
                              <Icone nom="scan" />
                              Scanner
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {facture.paiements
              .filter((p) => p.mode === 'cheque')
              .map((p) => (
                <SuiviCheque key={p.id} p={p} />
              ))}
            <p className="remarque">
              <Icone nom="coche" taille={16} />
              <span>Chaque paiement est compté dans l’encaissé, sur un compte ou en main.</span>
            </p>
          </section>

          {facture.avoirs.length > 0 && (
            <section className="pile">
              <h2>Avoirs</h2>
              <div className="tableau bloc">
                <table style={{ minWidth: 600 }}>
                  <thead>
                    <tr>
                      <th scope="col">Numéro</th>
                      <th scope="col">Date</th>
                      <th scope="col">Motif</th>
                      <th scope="col" className="num">
                        Montant
                      </th>
                      <th scope="col" aria-label="PDF" />
                    </tr>
                  </thead>
                  <tbody>
                    {facture.avoirs.map((a) => (
                      <tr key={a.id}>
                        <td className="fort">{a.numero}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{dateFr(a.date)}</td>
                        <td className={a.motif ? undefined : 'sous'}>{a.motif || 'Sans motif'}</td>
                        <td className="num fort">− {da(a.montant)}</td>
                        <td>
                          <a href={`/factures/${facture.id}/avoirs/${a.id}/pdf`} target="_blank" rel="noreferrer" className="lien-action">
                            <Icone nom="telecharger" taille={16} />
                            PDF
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="remarque">
                <Icone nom="coche" taille={16} />
                <span>L’avoir garde son propre numéro et son PDF, comme une facture.</span>
              </p>
            </section>
          )}

          <FraisFacture factureId={facture.id} frais={frais} />
        </div>

        <aside className="cote" aria-label="Reste à payer">
          <div className="tuile">
            <div className="deux-lignes">
              <span className="chiffre-titre">Reste à payer</span>
              <span className="chiffre-grand">{da(facture.reste)}</span>
              <span className="petit">
                {facture.reste > 0
                  ? `Échéance le ${dateFr(facture.echeance)}${echeance ? `, ${echeance[0].toLowerCase()}${echeance.slice(1)}` : ''}`
                  : etat === 'annulee'
                    ? 'Plus rien à payer sur cette facture'
                    : 'Facture réglée en totalité'}
              </span>
            </div>
            {etat !== 'annulee' && (
              <div className="pile" style={{ gap: 6 }}>
                <div className="jauge" role="img" aria-label={`${pct} % déjà réglé`}>
                  <div style={{ width: `${pct}%` }} />
                </div>
                <span className="petit">{pct}&nbsp;% déjà réglé</span>
              </div>
            )}
            <hr />
            <div className="cle-valeur">
              <span>Total à payer</span>
              <span>{da(aPayer)}</span>
            </div>
            {facture.avoir > 0 && (
              <div className="cle-valeur">
                <span>{facture.avoirs.length > 1 ? 'Avoirs' : 'Avoir'}</span>
                <span>− {da(facture.avoir)}</span>
              </div>
            )}
            <div className="cle-valeur">
              <span>Déjà réglé</span>
              <span>{da(regle)}</span>
            </div>
            {enAttente > 0 && (
              <div className="cle-valeur">
                <span>Dont chèque pas encore encaissé</span>
                <span>{da(enAttente)}</span>
              </div>
            )}
            {facture.reste > 0 && paiement}
          </div>
          {etat !== 'annulee' && <RapporteFacture facture={facture.total - facture.avoir} paye={payeClient} frais={frais} />}
        </aside>
      </div>
    </>
  )
}
