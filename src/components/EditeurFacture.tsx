'use client'

import { ApercuPdf } from './ApercuPdf'
import Link from 'next/link'
import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { enregistrerFacture, supprimerBrouillon } from '@/app/(app)/factures/actions'
import { ajouterJours, calculerLigne, ecrireRemise, lireRemise, montantRemiseGlobale, totaux } from '@/lib/calculs'
import { controlerFacture, type Controle, type Reperes } from '@/lib/controles'
import { da } from '@/lib/format'
import type { Projet } from '@/lib/projets'
import type { Client, DerniersPrix, Facture, ModePaiement, Service } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { ChoixProjet } from './FormsProjets'
import { AjoutServices, TableLignes, depuisService, ligneLibre, versSaisie, type LigneSaisie } from './Lignes'
import { PastilleFacture } from './pastilles'
import { Champ, Entete, Icone, Message, classeBouton, type Genre, type NomIcone } from './ui'

// Les modes de paiement d'une facture, dans l'ordre du choix.
const MODES_FACTURE: [ModePaiement, string][] = [
  ['virement', 'Virement'],
  ['cheque', 'Chèque'],
  ['especes', 'Espèces'],
]

type Props = {
  clients: Client[]
  services: Service[]
  // Le dernier prix fait à chaque client pour chaque service, lu dans ses devis (27/12/2026).
  derniersPrix?: DerniersPrix
  defauts: { delai_jours: number; mention_tva: string }
  jour: string
  // Brouillon existant. Sans lui, c'est une nouvelle facture.
  facture?: Facture
  // Numéro que prendra la prochaine facture validée.
  prochainNumero: string
  // Total du devis d'origine, quand le brouillon est une tranche d'un devis.
  totalDevis?: number
  clientInitial?: string
  // Les projets : la facture va à l'un d'eux (l'agence d'office), ses paiements suivent.
  projets: Projet[]
  // Repères des vérifications faites avant la validation.
  reperes: Reperes
}

// Une vérification : icône, titre, explication, lien pour corriger.
export function Verification({ c }: { c: Controle }) {
  return (
    <div className={`verification ${c.genre}`}>
      <Icone nom={c.genre === 'ok' ? 'coche' : 'alerte'} />
      <div>
        <span className="titre">{c.titre}</span>
        <span>{c.texte}</span>
        {c.lien && <Link href={c.lien.href}>{c.lien.label}</Link>}
      </div>
    </div>
  )
}

// Fenêtre posée sur la page : se ferme avec Échap ou le bouton de retour.
function Fenetre({ fermer, children }: { fermer: () => void; children: ReactNode }) {
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && fermer()
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [fermer])
  // Posée sur le corps de la page, au-dessus de tout le reste, barres comprises.
  return createPortal(
    <div className="fenetre scene" role="dialog" aria-modal="true">
      <div className="verre dialogue">{children}</div>
    </div>,
    document.body,
  )
}

// « 50 % », « 33,3 % »
const part = (montant: number, total: number) => `${String(Math.round((montant / total) * 1000) / 10).replace('.', ',')} %`

// Une facture en brouillon : tout se modifie. Elle prend son numéro quand on la valide, puis ne change plus.
function Editeur({ clients, services, derniersPrix, defauts, jour, facture, prochainNumero, totalDevis, clientInitial, projets, reperes }: Props) {
  const [etat, action, enCours] = useActionState(enregistrerFacture, {})
  const [clientId, setClientId] = useState(facture?.client_id ?? clientInitial ?? '')
  const [choix, setChoix] = useState(false)
  const [date, setDate] = useState(facture?.date ?? jour)
  const [echeance, setEcheance] = useState(facture?.echeance ?? ajouterJours(jour, defauts.delai_jours))
  const [objet, setObjet] = useState(facture?.objet ?? '')
  // Le mode de paiement de cette facture : celui de la fiche du client tant qu'on ne le change pas.
  const [mode, setMode] = useState<ModePaiement | null>(facture?.mode_paiement ?? null)
  const [projet, setProjet] = useState(facture?.projet_id ?? projets.find((p) => p.agence)?.id ?? '')
  const [lignes, setLignes] = useState<LigneSaisie[]>(() => versSaisie(facture?.lignes ?? []))
  const [remiseTotal, setRemiseTotal] = useState(ecrireRemise(facture?.remise_type ?? null, Number(facture?.remise_valeur ?? 0)))
  const [suivante, setSuivante] = useState(lignes.length)
  const [fenetre, setFenetre] = useState<'bloque' | 'attention' | null>(null)
  const [lu, setLu] = useState(false)
  const formulaire = useRef<HTMLFormElement>(null)
  const valider = useRef<HTMLButtonElement>(null)

  const client = clients.find((c) => c.id === clientId)
  const modeChoisi: ModePaiement = mode ?? client?.mode_paiement ?? 'virement'
  const t = totaux(lignes.map(calculerLigne))
  // Remise sur le total : les prix des lignes ne bougent pas, elle s'écrit à la fin de la facture.
  // Sur une facture issue d'un devis, la remise est celle du devis : pas de champ.
  const deDevis = !!facture?.devis_id
  const remiseSaisie = lireRemise(deDevis ? '' : remiseTotal)
  const remiseTotalDa = montantRemiseGlobale(t.total, remiseSaisie.type, remiseSaisie.valeur)
  const total = t.total - remiseTotalDa
  const controles = controlerFacture(reperes, client, date, total, prochainNumero)
  const aBloquer = controles.filter((c) => c.genre === 'bloque')
  const aAvertir = controles.filter((c) => c.genre === 'attention')
  const donnees = JSON.stringify({
    client_id: clientId,
    date,
    echeance,
    objet,
    mention_tva: facture?.mention_tva || defauts.mention_tva,
    mode_paiement: modeChoisi,
    projet_id: projet,
    remise_globale: deDevis ? '' : remiseTotal,
    lignes: lignes.map(({ service_id, designation, description, quantite, unite, prix, remise }) => ({ service_id, designation, description, quantite, unite, prix, remise })),
  })

  const bouton = (intention: string, label: string, genre: Genre = 'secondaire', icone?: NomIcone, extra = '') => (
    <button type="submit" name="intention" value={intention} className={classeBouton(genre, extra)} disabled={enCours}>
      {icone && <Icone nom={icone} />}
      {label}
    </button>
  )
  // Valider : impossible s'il manque une information obligatoire, confirmé s'il reste des avertissements.
  const demanderValidation = () => {
    if (aBloquer.length) return setFenetre('bloque')
    if (aAvertir.length) {
      setLu(false)
      return setFenetre('attention')
    }
    formulaire.current?.requestSubmit(valider.current)
  }
  const boutonValider = (extra = '') => (
    <button type="button" className={classeBouton('principal', extra)} disabled={enCours} onClick={demanderValidation}>
      <Icone nom="coche" />
      Valider la facture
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
      <form ref={formulaire} action={action} className="pile" style={{ gap: 24 }}>
        {facture && <input type="hidden" name="id" value={facture.id} />}
        <button ref={valider} type="submit" name="intention" value="valider" hidden tabIndex={-1} aria-hidden="true" />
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
              {facture && <ApercuPdf href={`/factures/${facture.id}/pdf`} nom="Facture en brouillon" />}
              {bouton('enregistrer', facture ? 'Enregistrer' : 'Enregistrer le brouillon')}
              {boutonValider()}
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
              <fieldset className="champ" style={{ flex: 'none' }}>
                <legend>Mode de paiement</legend>
                <div className="segment controle">
                  {MODES_FACTURE.map(([v, l]) => (
                    <label key={v}>
                      <input type="radio" name="mode_paiement_choix" value={v} checked={modeChoisi === v} onChange={() => setMode(v)} />
                      {l}
                    </label>
                  ))}
                </div>
              </fieldset>
              {projets.length > 1 && (
                <div className="rangee">
                  <ChoixProjet projets={projets} valeur={projet} surChoix={setProjet} id="projet_choix" />
                </div>
              )}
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
              {deDevis && (
                <p className="remarque">
                  <Icone nom="info" taille={16} />
                  <span>Les lignes et les prix viennent du devis : seuls leurs textes se changent ici. Pour un autre montant, change le devis.</span>
                </p>
              )}
              <TableLignes
                libre
                prixFige={deDevis}
                lignes={lignes}
                changer={(cle, champ, valeur) => setLignes((l) => l.map((x) => (x.cle === cle ? { ...x, [champ]: valeur } : x)))}
                retirer={(cle) => setLignes((l) => l.filter((x) => x.cle !== cle))}
              />
              {!deDevis && (
                <>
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
                    setLignes((l) => [...l, depuisService(s, suivante, derniersPrix?.[clientId]?.[s.id])])
                    setSuivante((n) => n + 1)
                  }}
                />
                </>
              )}
              {!deDevis && (
                <div className="rangee" style={{ alignItems: 'flex-end' }}>
                  <Champ
                    id="remise_total"
                    label="Remise sur le total"
                    taille="court"
                    droite
                    placeholder="% ou DA"
                    value={remiseTotal}
                    onChange={(e) => setRemiseTotal(e.target.value)}
                  />
                  <p style={{ flex: '2 1 260px', marginBottom: 12 }}>
                    {remiseTotalDa > 0
                      ? `Les prix des prestations restent les mêmes : ${da(t.total)}, moins ${da(remiseTotalDa)} de remise, soit ${da(total)}.`
                      : 'Les prix des prestations restent les mêmes : la remise s’écrit à la fin de la facture.'}
                  </p>
                </div>
              )}
              <div className="totaux">
                {(t.remise > 0 || remiseTotalDa > 0) && (
                  <>
                    <div>
                      <span>Sous-total</span>
                      <span className="chiffre">{da(t.brut)}</span>
                    </div>
                    {t.remise > 0 && (
                      <div>
                        <span>Remises</span>
                        <span className="chiffre">− {da(t.remise)}</span>
                      </div>
                    )}
                    {remiseTotalDa > 0 && (
                      <div>
                        <span>{t.remise > 0 ? 'Remise sur le total' : 'Remise'}</span>
                        <span className="chiffre">− {da(remiseTotalDa)}</span>
                      </div>
                    )}
                    <div className="trait" />
                  </>
                )}
                <div className="grand">
                  <span>Total</span>
                  <span className="chiffre">{da(total)}</span>
                </div>
                <div className="petit" style={{ textAlign: 'right' }}>
                  TVA non applicable
                </div>
              </div>
            </section>
          </div>

          <aside className="cote" aria-label="Validation de la facture">
            <div className="pile carte">
              <h2>Avant de valider</h2>
              {controles.map((c) => (
                <Verification key={c.titre} c={c} />
              ))}
              {!client && <p className="petit">Choisis le client pour vérifier ses informations.</p>}
              <div className="trait" />
              <div className="cle-valeur">
                <span>Prochain numéro</span>
                <span>{prochainNumero}</span>
              </div>
              {boutonValider('large')}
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
          </aside>
        </div>
      </form>
      {fenetre === 'bloque' && (
        <Fenetre fermer={() => setFenetre(null)}>
          <h1>Impossible de valider pour l’instant</h1>
          <p className="sous">Il manque des informations obligatoires sur une facture.</p>
          {aBloquer.map((c) => (
            <Verification key={c.titre} c={c} />
          ))}
          <p className="petit">Enregistre ton brouillon pour le retrouver dans Factures.</p>
          <div className="actions rangee">
            <button type="button" className={classeBouton()} onClick={() => setFenetre(null)}>
              Revenir au brouillon
            </button>
          </div>
        </Fenetre>
      )}
      {fenetre === 'attention' && (
        <Fenetre fermer={() => setFenetre(null)}>
          <h1>
            Valider malgré {aAvertir.length} avertissement{aAvertir.length > 1 ? 's' : ''} ?
          </h1>
          <p className="sous">La facture prendra le numéro {prochainNumero} et ne se modifiera plus.</p>
          {aAvertir.map((c) => (
            <Verification key={c.titre} c={c} />
          ))}
          <label className="coche-lu">
            <input type="checkbox" checked={lu} onChange={(e) => setLu(e.target.checked)} />
            <span>J’ai lu ces avertissements et je valide quand même.</span>
          </label>
          <div className="actions rangee">
            <button type="button" className={classeBouton()} onClick={() => setFenetre(null)}>
              Revenir au brouillon
            </button>
            <button
              type="button"
              className={classeBouton('principal')}
              disabled={!lu || enCours}
              onClick={() => {
                setFenetre(null)
                formulaire.current?.requestSubmit(valider.current)
              }}
            >
              <Icone nom="coche" />
              Valider la facture
            </button>
          </div>
        </Fenetre>
      )}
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
