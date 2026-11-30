'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerFacture, supprimerBrouillon } from '@/app/(app)/factures/actions'
import { ajouterJours, calculerLigne, totaux } from '@/lib/calculs'
import { da } from '@/lib/format'
import type { Client, Facture, Service } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { AjoutServices, TableLignes, depuisService, ligneLibre, versSaisie, type LigneSaisie } from './Lignes'
import { PastilleFacture } from './pastilles'
import { Champ, Entete, Icone, Message, classeBouton, type Genre, type NomIcone } from './ui'

type Props = {
  clients: Client[]
  services: Service[]
  defauts: { delai_jours: number; mention_tva: string }
  jour: string
  // Brouillon existant. Sans lui, c'est une nouvelle facture.
  facture?: Facture
  // Numéro que prendra la prochaine facture validée.
  prochainNumero: string
  // Total du devis d'origine, quand le brouillon est une tranche d'un devis.
  totalDevis?: number
  clientInitial?: string
}

// « 50 % », « 33,3 % »
const part = (montant: number, total: number) => `${String(Math.round((montant / total) * 1000) / 10).replace('.', ',')} %`

// Une facture en brouillon : tout se modifie. Elle prend son numéro quand on la valide, puis ne change plus.
function Editeur({ clients, services, defauts, jour, facture, prochainNumero, totalDevis, clientInitial }: Props) {
  const [etat, action, enCours] = useActionState(enregistrerFacture, {})
  const [clientId, setClientId] = useState(facture?.client_id ?? clientInitial ?? '')
  const [choix, setChoix] = useState(false)
  const [date, setDate] = useState(facture?.date ?? jour)
  const [echeance, setEcheance] = useState(facture?.echeance ?? ajouterJours(jour, defauts.delai_jours))
  const [objet, setObjet] = useState(facture?.objet ?? '')
  const [lignes, setLignes] = useState<LigneSaisie[]>(() => versSaisie(facture?.lignes ?? []))
  const [suivante, setSuivante] = useState(lignes.length)

  const client = clients.find((c) => c.id === clientId)
  const t = totaux(lignes.map(calculerLigne))
  const donnees = JSON.stringify({
    client_id: clientId,
    date,
    echeance,
    objet,
    mention_tva: facture?.mention_tva || defauts.mention_tva,
    lignes: lignes.map(({ service_id, designation, description, quantite, unite, prix, remise }) => ({ service_id, designation, description, quantite, unite, prix, remise })),
  })

  const bouton = (intention: string, label: string, genre: Genre = 'secondaire', icone?: NomIcone, extra = '') => (
    <button type="submit" name="intention" value={intention} className={classeBouton(genre, extra)} disabled={enCours}>
      {icone && <Icone nom={icone} />}
      {label}
    </button>
  )
  const enTranches = !!facture?.devis_id && (facture.tranches ?? 1) > 1
  const sous = !facture
    ? 'Elle reste en brouillon tant que tu ne la valides pas.'
    : facture.devis_numero
      ? enTranches
        ? `${facture.client_nom}, tranche ${facture.tranche} sur ${facture.tranches} du devis ${facture.devis_numero}`
        : `${facture.client_nom}, d’après le devis ${facture.devis_numero}`
      : facture.client_nom

  return (
    <>
      {/* La suppression a son propre formulaire : la touche Entrée dans un champ ne peut pas la déclencher. */}
      {facture && (
        <form id="supprimer-brouillon" action={supprimerBrouillon}>
          <input type="hidden" name="id" value={facture.id} />
        </form>
      )}
      <form action={action} className="pile" style={{ gap: 24 }}>
        {facture && <input type="hidden" name="id" value={facture.id} />}
        <input type="hidden" name="donnees" value={donnees} />
        <Entete
          retour={{ href: '/factures', label: 'Factures' }}
          titre={facture ? 'Facture en brouillon' : 'Nouvelle facture'}
          etiquette={<PastilleFacture etat="brouillon" />}
          sous={sous}
          actions={
            <>
              {facture && (
                <button type="submit" form="supprimer-brouillon" className={classeBouton('nu')} disabled={enCours}>
                  <Icone nom="corbeille" />
                  Supprimer le brouillon
                </button>
              )}
              {bouton('enregistrer', facture ? 'Enregistrer' : 'Enregistrer le brouillon')}
              {bouton('valider', 'Valider la facture', 'principal', 'coche')}
            </>
          }
        />
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        {etat.ok && <Message genre="ok">{etat.ok}</Message>}

        <div className="colonnes">
          <div className="principal-col">
            <section className="pile">
              <h2>Client et dates</h2>
              {clients.length === 0 ? (
                <div className="bloc vide">
                  <p>Il faut d’abord un client pour créer une facture.</p>
                  <Link href="/clients/nouveau" className={classeBouton()}>
                    <Icone nom="plus" />
                    Nouveau client
                  </Link>
                </div>
              ) : client && !choix ? (
                <div className="bloc carte-client">
                  <div className="deux-lignes">
                    <span className="fort">{client.nom}</span>
                    <span className="petit">{[client.contact, client.adresse].filter(Boolean).join(', ')}</span>
                  </div>
                  <button type="button" className="btn nu" onClick={() => setChoix(true)}>
                    Changer de client
                  </button>
                </div>
              ) : (
                <select
                  className="choix"
                  aria-label="Client de la facture"
                  value={clientId}
                  onChange={(e) => {
                    setClientId(e.target.value)
                    setChoix(false)
                  }}
                >
                  <option value="">Choisir un client</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nom}
                    </option>
                  ))}
                </select>
              )}
              <div className="rangee">
                <Champ id="date" label="Date de la facture" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                <Champ id="echeance" label="Échéance" type="date" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
              </div>
              <div className="rangee">
                <Champ
                  id="objet"
                  label="Objet"
                  taille="plein"
                  maxLength={160}
                  placeholder={lignes[0]?.designation || 'Repris de la première ligne'}
                  value={objet}
                  onChange={(e) => setObjet(e.target.value)}
                />
              </div>
            </section>

            <section className="pile">
              <h2>Lignes</h2>
              <TableLignes
                libre
                lignes={lignes}
                changer={(cle, champ, valeur) => setLignes((l) => l.map((x) => (x.cle === cle ? { ...x, [champ]: valeur } : x)))}
                retirer={(cle) => setLignes((l) => l.filter((x) => x.cle !== cle))}
              />
              <div className="ajouts">
                <button
                  type="button"
                  className={classeBouton('nu', 'bas')}
                  onClick={() => {
                    setLignes((l) => [...l, ligneLibre(suivante)])
                    setSuivante((n) => n + 1)
                  }}
                >
                  <Icone nom="plus" />
                  Ajouter une ligne
                </button>
              </div>
              <AjoutServices
                services={services}
                pris={lignes.map((l) => l.service_id)}
                ajouter={(s) => {
                  setLignes((l) => [...l, depuisService(s, suivante)])
                  setSuivante((n) => n + 1)
                }}
              />
              <div className="totaux">
                {t.remise > 0 && (
                  <>
                    <div>
                      <span>Sous-total</span>
                      <span className="chiffre">{da(t.brut)}</span>
                    </div>
                    <div>
                      <span>Remises</span>
                      <span className="chiffre">− {da(t.remise)}</span>
                    </div>
                    <div className="trait" />
                  </>
                )}
                <div className="grand">
                  <span>Total</span>
                  <span className="chiffre">{da(t.total)}</span>
                </div>
                <div className="petit" style={{ textAlign: 'right' }}>
                  TVA non applicable
                </div>
              </div>
            </section>
          </div>

          <aside className="cote" aria-label="Validation de la facture">
            <div className="pile carte">
              <h2>Validation</h2>
              <div className="cle-valeur">
                <span>Numéro</span>
                <span className="sous">À la validation</span>
              </div>
              <div className="cle-valeur">
                <span>Prochain numéro</span>
                <span>{prochainNumero}</span>
              </div>
              <div className="trait" />
              <p className="remarque">
                <Icone nom="cadenas" taille={16} />
                <span>Un brouillon se modifie et se supprime. Une facture validée ne se modifie plus.</span>
              </p>
              {bouton('valider', 'Valider la facture', 'principal', 'coche', 'large')}
            </div>
            {facture?.devis_id && facture.devis_numero && (
              <div className="pile carte">
                <h2>Devis d’origine</h2>
                <Link href={`/devis/${facture.devis_id}`} className="numero" style={{ alignSelf: 'flex-start' }}>
                  {facture.devis_numero}
                </Link>
                {enTranches && (
                  <div className="cle-valeur">
                    <span>Tranche</span>
                    <span>
                      {facture.tranche} sur {facture.tranches}
                    </span>
                  </div>
                )}
                {totalDevis ? (
                  <>
                    <div className="cle-valeur">
                      <span>Part du devis</span>
                      <span>{part(t.total, totalDevis)}</span>
                    </div>
                    <div className="cle-valeur">
                      <span>Montant du devis</span>
                      <span>{da(totalDevis)}</span>
                    </div>
                  </>
                ) : null}
              </div>
            )}
            <p className="note">Un paiement en espèces ajoute le droit de timbre au moment où tu l’enregistres.</p>
          </aside>
        </div>
      </form>
    </>
  )
}

// Une nouvelle facture repart d'un formulaire vide après l'enregistrement.
export function EditeurFacture(props: Props) {
  if (props.facture) return <Editeur {...props} />
  return (
    <ANeuf>
      <Editeur {...props} />
    </ANeuf>
  )
}
