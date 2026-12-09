'use client'

// L'éditeur d'une facture de la LLC (partie 3, lot 2, maquette du 05/12/2026) : son client, sa devise, Stripe ou virement,
// le lien de paiement Stripe, son projet, ses lignes. Elle part en anglais, sans droit de timbre.
import { ApercuPdf } from './ApercuPdf'
import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerFactureLlc, supprimerBrouillonLlc } from '@/app/(app)/llc/factures/actions'
import { ajouterJours } from '@/lib/calculs'
import { DEVISES_LLC, HORS_CA, PAIEMENTS_LLC, ecrireRemiseLlc, lireRemiseLlc, montantLlc, montantRemiseLlc, totalLigne, type ClientLlc, type DeviseLlc, type FactureLlc, type PaiementLlc } from '@/lib/llc'
import type { Projet } from '@/lib/projets'
import { ChoixProjet } from './FormsProjets'
import { PastilleFacture } from './pastilles'
import { Champ, Entete, Icone, Message, classeBouton } from './ui'

type Ligne = { cle: number; designation: string; detail: string; quantite: string; prix: string }

// Un nombre saisi (« 1 500,50 ») ; vide ou faux, il compte pour zéro.
const lu = (v: string) => {
  const n = parseFloat(v.replace(/[\s  ]/g, '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : 0
}
const ecrit = (n: number, decimales: boolean) => (decimales ? n.toFixed(2) : String(n)).replace('.', ',')

function Choix<T extends string>({ nom, label, options, valeur, surChoix }: { nom: string; label: string; options: [T, string][]; valeur: T; surChoix: (v: T) => void }) {
  return (
    <fieldset className="champ">
      <legend>{label}</legend>
      <div className="segment controle">
        {options.map(([v, l]) => (
          <label key={v}>
            <input type="radio" name={nom} value={v} checked={valeur === v} onChange={() => surChoix(v)} />
            {l}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function EditeurFactureLlc({
  facture,
  clients,
  projets,
  prochain,
  jour,
}: {
  facture?: FactureLlc
  clients: ClientLlc[]
  projets: Projet[]
  prochain: string
  jour: string
}) {
  const [etat, action, enCours] = useActionState(enregistrerFactureLlc, {})
  const [clientId, setClientId] = useState(facture?.client_id ?? '')
  const [devise, setDevise] = useState<DeviseLlc>(facture?.devise ?? 'USD')
  const [paiement, setPaiement] = useState<PaiementLlc>(facture?.paiement ?? 'stripe')
  const [date, setDate] = useState(facture?.date ?? jour)
  const [echeance, setEcheance] = useState(facture?.echeance ?? ajouterJours(jour, 15))
  const [lien, setLien] = useState(facture?.lien_stripe ?? '')
  const [objet, setObjet] = useState(facture?.objet ?? '')
  const [projet, setProjet] = useState(facture?.projet_id ?? projets.find((p) => p.agence)?.id ?? '')
  const depart: Ligne[] = facture?.lignes.length
    ? facture.lignes.map((l, i) => ({ cle: i, designation: l.designation, detail: l.detail, quantite: ecrit(l.quantite, false), prix: ecrit(l.prix, true) }))
    : [{ cle: 0, designation: '', detail: '', quantite: '1', prix: '' }]
  const [lignes, setLignes] = useState<Ligne[]>(depart)
  const [suivante, setSuivante] = useState(depart.length)

  // Le client choisi propose sa devise et sa façon de payer ; on peut les changer ensuite.
  function choisirClient(id: string) {
    setClientId(id)
    const c = clients.find((x) => x.id === id)
    if (c) {
      setDevise(c.devise)
      setPaiement(c.paiement)
    }
  }
  const [remise, setRemise] = useState(etat.valeurs?.remise ?? ecrireRemiseLlc(facture?.remise_type ?? null, facture?.remise_valeur ?? 0))
  const changer = (cle: number, champ: keyof Omit<Ligne, 'cle'>, valeur: string) => setLignes((l) => l.map((x) => (x.cle === cle ? { ...x, [champ]: valeur } : x)))
  const sousTotal = lignes.reduce((t, l) => t + Math.round(totalLigne({ quantite: lu(l.quantite), prix: lu(l.prix) }) * 100), 0) / 100
  const saisieRemise = lireRemiseLlc(remise)
  const montantRemise = montantRemiseLlc(sousTotal, saisieRemise.type, saisieRemise.valeur)
  const total = Math.round((sousTotal - montantRemise) * 100) / 100
  const donnees = JSON.stringify(lignes.map(({ designation, detail, quantite, prix }) => ({ designation, detail, quantite, prix })))
  // Un brouillon déjà créé (même si l'envoi a échoué ensuite) est repris, pas recréé.
  const factureId = facture?.id ?? etat.valeurs?.id ?? ''
  const unite = devise === 'EUR' ? '€' : '$'

  const boutonValider = (large?: boolean) => (
    <button type="submit" name="intention" value="valider" className={classeBouton('principal', large ? 'large' : '')} disabled={enCours || !clientId}>
      <Icone nom="coche" />
      Valider la facture
    </button>
  )

  return (
    <>
      {factureId && (
        <form id="supprimer-brouillon-llc" action={supprimerBrouillonLlc}>
          <input type="hidden" name="id" value={factureId} />
        </form>
      )}
      <form action={action} className="pile" style={{ gap: 24 }}>
        {factureId && <input type="hidden" name="id" value={factureId} />}
        <input type="hidden" name="lignes" value={donnees} />
        <input type="hidden" name="remise" value={remise} />
        <input type="hidden" name="client_id" value={clientId} />
        {projets.length > 1 && <input type="hidden" name="projet_id" value={projet} />}
        <Entete
          retour={{ href: '/llc/factures', label: 'Factures' }}
          titre={factureId ? 'Facture en brouillon' : 'Nouvelle facture'}
          etiquette={<PastilleFacture etat="brouillon" />}
          sous="Facture de la LLC. Elle reste en brouillon tant que tu ne la valides pas."
          actions={
            <>
              {factureId && <ApercuPdf href={`/llc/factures/${factureId}/pdf`} nom="Draft invoice" />}
              {factureId && (
                <button type="submit" form="supprimer-brouillon-llc" className={classeBouton('nu')} disabled={enCours}>
                  <Icone nom="corbeille" />
                  Supprimer le brouillon
                </button>
              )}
              <button type="submit" name="intention" value="enregistrer" className={classeBouton()} disabled={enCours || !clientId}>
                {factureId ? 'Enregistrer' : 'Enregistrer le brouillon'}
              </button>
              {boutonValider()}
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
                  <p>Il faut d’abord un client de la LLC pour créer une facture.</p>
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
                <Champ id="date" label="Date de la facture" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                <Champ id="echeance" label="Échéance" type="date" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
              </div>
              <div className="rangee">
                <Choix nom="devise" label="Devise" options={DEVISES_LLC} valeur={devise} surChoix={setDevise} />
                <Choix nom="paiement" label="Payée par" options={PAIEMENTS_LLC} valeur={paiement} surChoix={setPaiement} />
              </div>
              {paiement === 'stripe' && (
                <div className="rangee">
                  <Champ
                    id="lien_stripe"
                    label="Lien de paiement Stripe"
                    taille="plein"
                    type="url"
                    maxLength={500}
                    placeholder="https://buy.stripe.com/…"
                    value={lien}
                    onChange={(e) => setLien(e.target.value)}
                  />
                </div>
              )}
              {projets.length > 1 && (
                <div className="rangee">
                  <ChoixProjet projets={projets} valeur={projet} surChoix={setProjet} id="projet_choix" />
                </div>
              )}
              <div className="rangee">
                <Champ id="objet" label="Objet" taille="plein" maxLength={240} placeholder="En anglais, comme la facture" value={objet} onChange={(e) => setObjet(e.target.value)} />
              </div>
              <p className="remarque">
                <Icone nom="info" taille={16} />
                <span>
                  La devise et « Payée par » viennent de la fiche du client ; tu peux les changer ici. Le lien Stripe, tu le copies depuis Stripe : il va sur la facture.
                </span>
              </p>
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
                              <input
                                className="saisie"
                                aria-label="Désignation"
                                placeholder="Désignation, en anglais"
                                maxLength={240}
                                value={l.designation}
                                onChange={(e) => changer(l.cle, 'designation', e.target.value)}
                              />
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
                            <input
                              className="saisie droite"
                              aria-label={`Quantité, ${l.designation || 'ligne'}`}
                              inputMode="decimal"
                              value={l.quantite}
                              onChange={(e) => changer(l.cle, 'quantite', e.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              className="saisie droite"
                              aria-label={`Prix unitaire, ${l.designation || 'ligne'}`}
                              inputMode="decimal"
                              value={l.prix}
                              onChange={(e) => changer(l.cle, 'prix', e.target.value)}
                            />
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
                <p style={{ flex: '2 1 260px', marginBottom: 12 }}>
                  {montantRemise > 0
                    ? `${montantLlc(sousTotal, devise)}, moins ${montantLlc(montantRemise, devise)} de remise, soit ${montantLlc(total, devise)}.`
                    : 'Écris « 10 % » ou un montant : la remise s’écrit à la fin de la facture.'}
                </p>
              </div>
              <div className="totaux">
                <div className="grand">
                  <span>Total</span>
                  <span className="chiffre">{montantLlc(total, devise)}</span>
                </div>
              </div>
            </section>
          </div>

          <aside className="cote" aria-label="Validation de la facture">
            <div className="pile carte">
              <h2>Avant de valider</h2>
              <div className="cle-valeur">
                <span>Prochain numéro</span>
                <span>{prochain}</span>
              </div>
              <div className="cle-valeur">
                <span>Langue de la facture</span>
                <span>Anglais</span>
              </div>
              <div className="cle-valeur">
                <span>Droit de timbre</span>
                <span>Aucun</span>
              </div>
              {boutonValider(true)}
            </div>
            <p className="remarque">
              <Icone nom="info" taille={16} />
              <span>Écris l’objet et les lignes en anglais, comme la facture.</span>
            </p>
            <p className="remarque">
              <Icone nom="info" taille={16} />
              <span>{HORS_CA}</span>
            </p>
          </aside>
        </div>
      </form>
    </>
  )
}
