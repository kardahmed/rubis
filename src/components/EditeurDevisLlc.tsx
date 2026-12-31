'use client'

// L'éditeur d'un devis de la LLC (31/12/2026) : son client, sa devise, sa validité, son objet, ses lignes et sa remise.
// Il part en anglais, comme ses factures ; envoyé, il prend le numéro suivant de la série des devis.
import { ApercuPdf } from './ApercuPdf'
import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerDevisLlc, supprimerBrouillonDevisLlc } from '@/app/(app)/llc/devis/actions'
import { ajouterJours } from '@/lib/calculs'
import { DEVISES_LLC, ecrireRemiseLlc, lireRemiseLlc, montantLlc, montantRemiseLlc, totalLigne, type ClientLlc, type DeviseLlc, type DevisLlc } from '@/lib/llc'
import { PastilleDevis } from './pastilles'
import { Champ, Entete, Icone, Message, classeBouton } from './ui'

type Ligne = { cle: number; designation: string; detail: string; quantite: string; prix: string }

const lu = (v: string) => {
  const n = parseFloat(v.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : 0
}
const ecrit = (n: number, decimales: boolean) => (decimales ? n.toFixed(2) : String(n)).replace('.', ',')

export function EditeurDevisLlc({ devis, clients, prochain, jour, clientDepart }: { devis?: DevisLlc; clients: ClientLlc[]; prochain: string; jour: string; clientDepart?: string }) {
  const [etat, action, enCours] = useActionState(enregistrerDevisLlc, {})
  const depart = clients.find((c) => c.id === (devis?.client_id ?? clientDepart))
  const [clientId, setClientId] = useState(depart?.id ?? '')
  const [devise, setDevise] = useState<DeviseLlc>(devis?.devise ?? depart?.devise ?? 'USD')
  const [date, setDate] = useState(devis?.date ?? jour)
  const [validite, setValidite] = useState(devis?.validite ?? ajouterJours(jour, 30))
  const [objet, setObjet] = useState(devis?.objet ?? '')
  const premieres: Ligne[] = devis?.lignes.length
    ? devis.lignes.map((l, i) => ({ cle: i, designation: l.designation, detail: l.detail, quantite: ecrit(l.quantite, false), prix: ecrit(l.prix, true) }))
    : [{ cle: 0, designation: '', detail: '', quantite: '1', prix: '' }]
  const [lignes, setLignes] = useState<Ligne[]>(premieres)
  const [suivante, setSuivante] = useState(premieres.length)
  const [remise, setRemise] = useState(etat.valeurs?.remise ?? ecrireRemiseLlc(devis?.remise_type ?? null, devis?.remise_valeur ?? 0))

  function choisirClient(id: string) {
    setClientId(id)
    const c = clients.find((x) => x.id === id)
    if (c) setDevise(c.devise)
  }
  const changer = (cle: number, champ: keyof Omit<Ligne, 'cle'>, valeur: string) => setLignes((l) => l.map((x) => (x.cle === cle ? { ...x, [champ]: valeur } : x)))
  const sousTotal = lignes.reduce((t, l) => t + Math.round(totalLigne({ quantite: lu(l.quantite), prix: lu(l.prix) }) * 100), 0) / 100
  const saisieRemise = lireRemiseLlc(remise)
  const montantRemise = montantRemiseLlc(sousTotal, saisieRemise.type, saisieRemise.valeur)
  const total = Math.round((sousTotal - montantRemise) * 100) / 100
  const donnees = JSON.stringify(lignes.map(({ designation, detail, quantite, prix }) => ({ designation, detail, quantite, prix })))
  const devisId = devis?.id ?? etat.valeurs?.id ?? ''
  const unite = devise === 'EUR' ? '€' : '$'

  const boutonEnvoyer = (large?: boolean) => (
    <button type="submit" name="intention" value="envoyer" className={classeBouton('principal', large ? 'large' : '')} disabled={enCours || !clientId}>
      <Icone nom="envoi" />
      Envoyer le devis
    </button>
  )

  return (
    <>
      {devisId && (
        <form id="supprimer-devis-llc" action={supprimerBrouillonDevisLlc}>
          <input type="hidden" name="id" value={devisId} />
        </form>
      )}
      <form action={action} className="pile" style={{ gap: 24 }}>
        {devisId && <input type="hidden" name="id" value={devisId} />}
        <input type="hidden" name="lignes" value={donnees} />
        <input type="hidden" name="remise" value={remise} />
        <input type="hidden" name="client_id" value={clientId} />
        <Entete
          retour={{ href: '/llc/devis', label: 'Devis' }}
          titre={devisId ? 'Devis en brouillon' : 'Nouveau devis'}
          etiquette={<PastilleDevis statut="brouillon" />}
          actions={
            <>
              {devisId && <ApercuPdf href={`/llc/devis/${devisId}/pdf`} nom="Draft quote" />}
              {devisId && (
                <button type="submit" form="supprimer-devis-llc" className={classeBouton('nu')} disabled={enCours}>
                  <Icone nom="corbeille" />
                  Supprimer le brouillon
                </button>
              )}
              <button type="submit" name="intention" value="enregistrer" className={classeBouton()} disabled={enCours || !clientId}>
                {devisId ? 'Enregistrer' : 'Enregistrer le brouillon'}
              </button>
              {boutonEnvoyer()}
            </>
          }
        />
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}

        <div className="colonnes">
          <div className="principal-col">
            <section className="pile">
              <h2>Client et dates</h2>
              {clients.length === 0 ? (
                <div className="bloc vide">
                  <p>Il faut d’abord un client de la LLC pour créer un devis.</p>
                  <Link href="/llc/clients/nouveau" className={classeBouton()}>
                    <Icone nom="plus" />
                    Nouveau client
                  </Link>
                </div>
              ) : (
                <div className="rangee">
                  <div className="champ plein">
                    <label htmlFor="client_choix">Client</label>
                    <select id="client_choix" className="choix" value={clientId} onChange={(e) => choisirClient(e.target.value)}>
                      <option value="">Choisir un client</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.pays ? `${c.nom}, ${c.pays}` : c.nom}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
              <div className="rangee">
                <Champ id="date" label="Date du devis" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                <Champ id="validite" label="Valable jusqu’au" type="date" value={validite} onChange={(e) => setValidite(e.target.value)} />
              </div>
              <div className="rangee">
                <fieldset className="champ">
                  <legend>Devise</legend>
                  <div className="segment controle">
                    {DEVISES_LLC.map(([v, l]) => (
                      <label key={v}>
                        <input type="radio" name="devise" value={v} checked={devise === v} onChange={() => setDevise(v)} />
                        {l}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
              <div className="rangee">
                <Champ id="objet" label="Objet" taille="plein" maxLength={240} placeholder="En anglais, comme le devis" value={objet} onChange={(e) => setObjet(e.target.value)} />
              </div>
            </section>

            <section className="pile">
              <h2>Lignes</h2>
              {lignes.length ? (
                <div className="tableau serre bloc">
                  <table className="lignes" style={{ minWidth: 640 }}>
                    <thead>
                      <tr>
                        <th scope="col">Désignation</th>
                        <th scope="col" className="num" style={{ width: 96 }}>
                          Quantité
                        </th>
                        <th scope="col" className="num" style={{ width: 140 }}>
                          Prix unitaire ({unite})
                        </th>
                        <th scope="col" className="num" style={{ width: 130 }}>
                          Total
                        </th>
                        <th scope="col" aria-label="Retirer" style={{ width: 60 }} />
                      </tr>
                    </thead>
                    <tbody>
                      {lignes.map((l) => (
                        <tr key={l.cle}>
                          <td>
                            <div className="pile" style={{ gap: 6 }}>
                              <input className="saisie" aria-label="Désignation" placeholder="Désignation, en anglais" maxLength={240} value={l.designation} onChange={(e) => changer(l.cle, 'designation', e.target.value)} />
                              <input
                                className="saisie"
                                aria-label={`Détail, ${l.designation || 'ligne'}`}
                                placeholder="Détail (facultatif)"
                                maxLength={240}
                                value={l.detail}
                                onChange={(e) => changer(l.cle, 'detail', e.target.value)}
                              />
                            </div>
                          </td>
                          <td>
                            <input className="saisie droite" aria-label={`Quantité, ${l.designation || 'ligne'}`} inputMode="decimal" value={l.quantite} onChange={(e) => changer(l.cle, 'quantite', e.target.value)} />
                          </td>
                          <td>
                            <input className="saisie droite" aria-label={`Prix unitaire, ${l.designation || 'ligne'}`} inputMode="decimal" value={l.prix} onChange={(e) => changer(l.cle, 'prix', e.target.value)} />
                          </td>
                          <td className="num fort">{montantLlc(totalLigne({ quantite: lu(l.quantite), prix: lu(l.prix) }), devise)}</td>
                          <td>
                            <button type="button" className="btn-icone" aria-label={`Retirer ${l.designation || 'la ligne'}`} title="Retirer" onClick={() => setLignes((x) => x.filter((y) => y.cle !== l.cle))}>
                              <Icone nom="corbeille" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="sous">Aucune ligne pour l’instant.</p>
              )}
              <div className="ajouts">
                <button
                  type="button"
                  className={classeBouton('nu', 'bas')}
                  onClick={() => {
                    setLignes((l) => [...l, { cle: suivante, designation: '', detail: '', quantite: '1', prix: '' }])
                    setSuivante((n) => n + 1)
                  }}
                >
                  <Icone nom="plus" />
                  Ajouter une ligne
                </button>
              </div>
              <div className="rangee" style={{ alignItems: 'flex-end' }}>
                <Champ id="remise_total" label="Remise sur le total" taille="court" droite placeholder={`% ou ${unite}`} value={remise} onChange={(e) => setRemise(e.target.value)} />
                {montantRemise > 0 && (
                  <p style={{ flex: '2 1 260px', marginBottom: 12 }}>{`${montantLlc(sousTotal, devise)}, moins ${montantLlc(montantRemise, devise)} de remise, soit ${montantLlc(total, devise)}.`}</p>
                )}
              </div>
              <div className="totaux">
                <div className="grand">
                  <span>Total</span>
                  <span className="chiffre">{montantLlc(total, devise)}</span>
                </div>
              </div>
            </section>
          </div>

          <aside className="cote" aria-label="Envoi du devis">
            <div className="pile carte">
              <h2>Avant d’envoyer</h2>
              <div className="cle-valeur">
                <span>Prochain numéro</span>
                <span>{prochain}</span>
              </div>
              <div className="cle-valeur">
                <span>Langue du devis</span>
                <span>Anglais</span>
              </div>
              {boutonEnvoyer(true)}
            </div>
          </aside>
        </div>
      </form>
    </>
  )
}
