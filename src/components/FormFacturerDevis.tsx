'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { facturerDevis } from '@/app/(app)/factures/actions'
import { dateFr, enDinars, tranchesParDefaut } from '@/lib/calculs'
import { controlerFacture, type Reperes } from '@/lib/controles'
import { da, lireMontant, nombre } from '@/lib/format'
import type { Activite, Client, ModePaiement } from '@/lib/types'
import { ApercuPdf } from './ApercuPdf'
import { Verification } from './EditeurFacture'
import { Icone, Message, classeBouton } from './ui'

type Props = {
  devis: { id: string; numero: string; client_nom: string; total: number; acompte_pct: number }
  // Ce qui reste à facturer : tout le devis, ou moins si des factures existent déjà.
  reste: number
  // Les activités de la carte d'auto-entrepreneur : ce sont les lignes de la facture.
  activites: Activite[]
  client: Client | undefined
  emetteur: string
  reperes: Reperes
  prochainNumero: string
  defauts: { date: string; echeance: string; mode: ModePaiement }
}

// « 50 », « 33,33 »
const pourcent = (montant: number, total: number) => String(Math.round((montant / total) * 10000) / 100).replace('.', ',')

const MODES: [ModePaiement, string][] = [
  ['virement', 'Virement'],
  ['cheque', 'Chèque'],
  ['especes', 'Espèces'],
]

// Fenêtre « Devis accepté : facturer » : nombre de factures, activités de la carte et leur montant,
// date, échéance, paiement, vérifications et aperçu, puis « Émettre » (sans brouillon).
export function FormFacturerDevis({ devis, reste, activites, client, emetteur, reperes, prochainNumero, defauts }: Props) {
  const [etat, action, enCours] = useActionState(facturerDevis, {})
  const entier = reste === devis.total
  // Deux factures reprennent l'acompte du devis ; le reste d'un devis déjà facturé en partie part en une fois.
  const acompte = entier ? devis.acompte_pct : 0
  const proposes = (n: number) => tranchesParDefaut(reste, n, acompte)

  const [tranches, setTranches] = useState(1)
  const [montants, setMontants] = useState<string[]>(() => proposes(1).map(nombre))
  const [parts, setParts] = useState<string[]>(() => proposes(1).map((m) => pourcent(m, reste)))
  // Par défaut, tout sur la première activité de la carte (celle de la déclaration).
  const [coches, setCoches] = useState<boolean[]>(() => activites.map((_, i) => i === 0))
  const [sommes, setSommes] = useState<string[]>(() => activites.map((_, i) => (i === 0 ? nombre(reste) : '')))
  const [date, setDate] = useState(defauts.date)
  const [echeance, setEcheance] = useState(defauts.echeance)
  const [mode, setMode] = useState<ModePaiement>(defauts.mode)

  const valeurs = montants.map(lireMontant)
  const somme = valeurs.reduce((a, m) => a + m, 0)
  const tranchesJustes = somme === reste && valeurs.every((m) => m > 0)
  const choisies = activites.map((a, i) => ({ ...a, montant: coches[i] ? lireMontant(sommes[i]) : 0 })).filter((a) => a.montant > 0)
  const totalActivites = choisies.reduce((a, c) => a + c.montant, 0)
  const ecart = reste - totalActivites
  const activitesJustes = choisies.length > 0 && ecart === 0
  const juste = tranchesJustes && activitesJustes

  // Vérifications d'émission : sur le total émis aujourd'hui (le plafond compte toutes les factures).
  const controles = controlerFacture(reperes, client, date, reste, prochainNumero).filter((c) => c.genre !== 'ok')
  const bloque = controles.some((c) => c.genre === 'bloque')

  // Aperçu : la première facture, au prorata de sa part.
  const premiere = valeurs[0] ?? reste
  const apercu = choisies.map((a) => ({ nom: a.nom, montant: tranches > 1 ? Math.round((a.montant * premiere) / reste) : a.montant }))
  const lienPdf = `/devis/${devis.id}/apercu-facture?${new URLSearchParams({
    date,
    echeance,
    mode,
    lignes: JSON.stringify(apercu.map((a) => [a.nom, choisies.find((c) => c.nom === a.nom)?.code ?? '', a.montant])),
  })}`

  const changerNombre = (n: number) => {
    setTranches(n)
    setMontants(proposes(n).map(nombre))
    setParts(proposes(n).map((m) => pourcent(m, reste)))
  }
  const changerMontant = (i: number, saisie: string) => {
    setMontants((l) => l.map((x, j) => (j === i ? saisie : x)))
    setParts((l) => l.map((x, j) => (j === i ? pourcent(lireMontant(saisie), reste) : x)))
  }
  const changerPart = (i: number, saisie: string) => {
    const pct = parseFloat(saisie.replace(/[^\d,.]/g, '').replace(',', '.'))
    setParts((l) => l.map((x, j) => (j === i ? saisie : x)))
    setMontants((l) => l.map((x, j) => (j === i ? nombre(Number.isFinite(pct) ? Math.round((reste * Math.min(pct, 100)) / 100) : 0) : x)))
  }
  const cocher = (i: number, on: boolean) => {
    setCoches((l) => l.map((x, j) => (j === i ? on : x)))
    // Une activité cochée reçoit ce qui manque encore ; décochée, son montant repart.
    if (on && !lireMontant(sommes[i]) && ecart > 0) setSommes((l) => l.map((x, j) => (j === i ? nombre(ecart) : x)))
  }

  return (
    <div className="facturer">
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">{entier ? 'Devis accepté : facturer' : 'Facturer le reste'}</h1>
        <p className="sous">
          {devis.numero}, {devis.client_nom} · {da(reste)}
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="devis_id" value={devis.id} />
        <input type="hidden" name="montants" value={JSON.stringify(valeurs)} />
        <input type="hidden" name="activites" value={JSON.stringify(choisies.map((a) => ({ code: a.code, montant: a.montant })))} />
        <div className="facturer-corps">
          <div className="pile" style={{ gap: 14, flex: '1 1 480px', minWidth: 0 }}>
            <fieldset className="champ">
              <legend>Nombre de factures</legend>
              <div className="segment controle">
                {[1, 2, 3, 4].map((n) => (
                  <label key={n}>
                    <input type="radio" name="nombre" value={n} checked={n === tranches} onChange={() => changerNombre(n)} />
                    {n}
                  </label>
                ))}
              </div>
            </fieldset>
            {tranches > 1 && (
              <div className="pile">
                {valeurs.map((_, i) => (
                  <div key={i} className="rangee" style={{ alignItems: 'flex-end', gap: 12 }}>
                    <div className="fort" style={{ flex: '1 1 100px', minWidth: 0, display: 'flex', alignItems: 'center', height: 44 }}>
                      Facture {i + 1}
                    </div>
                    <div className="champ" style={{ flex: '0 1 110px' }}>
                      <label htmlFor={`part-${i}`}>Part</label>
                      <div className="unite">
                        <input id={`part-${i}`} className="droite" inputMode="decimal" value={parts[i]} onChange={(e) => changerPart(i, e.target.value)} />
                        <span>%</span>
                      </div>
                    </div>
                    <div className="champ" style={{ flex: '0 1 180px' }}>
                      <label htmlFor={`montant-${i}`}>Montant</label>
                      <div className="unite">
                        <input id={`montant-${i}`} className="droite" inputMode="numeric" value={montants[i]} onChange={(e) => changerMontant(i, e.target.value)} />
                        <span>DA</span>
                      </div>
                    </div>
                  </div>
                ))}
                {!tranchesJustes && (
                  <p className="remarque" style={{ fontWeight: 600 }}>
                    <Icone nom="alerte" taille={16} />
                    <span>
                      Total des factures : {da(somme)}. {somme < reste ? `Il manque ${da(reste - somme)}.` : `Il y a ${da(somme - reste)} de trop.`}
                    </span>
                  </p>
                )}
              </div>
            )}
            <fieldset className="champ">
              <legend>Activités de ta carte sur la facture</legend>
              {activites.length ? (
                <div className="pile" style={{ gap: 8 }}>
                  {activites.map((a, i) => (
                    <div key={a.code || a.nom} className={`activite${coches[i] ? ' choisie' : ''}`}>
                      <label className="activite-nom">
                        <input type="checkbox" checked={coches[i]} onChange={(e) => cocher(i, e.target.checked)} />
                        <span className="deux-lignes">
                          <span className="fort">{a.nom}</span>
                          {a.code && <span className="petit">Code {a.code}</span>}
                        </span>
                      </label>
                      <div className="unite" style={{ width: 160 }}>
                        <input
                          className="droite"
                          inputMode="numeric"
                          aria-label={`Montant pour ${a.nom}`}
                          value={coches[i] ? sommes[i] : ''}
                          placeholder="—"
                          disabled={!coches[i]}
                          onChange={(e) => setSommes((l) => l.map((x, j) => (j === i ? e.target.value : x)))}
                        />
                        <span>DA</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <Message genre="erreur">
                  Aucune activité sur ta carte. Ajoute-les dans <Link href="/mes-informations">Mes informations</Link>.
                </Message>
              )}
            </fieldset>
            <div className={`verification ${activitesJustes ? 'ok' : 'attention'}`}>
              <Icone nom={activitesJustes ? 'coche' : 'alerte'} />
              <div>
                <span className="titre">Total des activités : {da(totalActivites)}</span>
                <span>{activitesJustes ? `Égal ${entier ? 'au montant du devis' : 'au reste à facturer'}.` : ecart > 0 ? `Il manque ${da(ecart)}.` : `Il y a ${da(-ecart)} de trop.`}</span>
              </div>
            </div>
            <div className="rangee" style={{ gap: 12, alignItems: 'flex-end' }}>
              <div className="champ">
                <label htmlFor="date">Date de la facture</label>
                <input id="date" name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="champ">
                <label htmlFor="echeance">Échéance</label>
                <input id="echeance" name="echeance" type="date" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
              </div>
              <div className="champ">
                <label htmlFor="mode_paiement">Payée par</label>
                <select id="mode_paiement" name="mode_paiement" className="choix" value={mode} onChange={(e) => setMode(e.target.value as ModePaiement)}>
                  {MODES.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {controles.map((c) => (
              <Verification key={c.titre} c={c} />
            ))}
          </div>
          <div className="facturer-apercu" aria-label="Aperçu de la facture">
            <span className="petit">Aperçu{tranches > 1 ? ' de la facture 1' : ''}</span>
            <div className="mini-facture">
              <div className="rangee" style={{ justifyContent: 'space-between' }}>
                <span className="fort">{emetteur}</span>
                <span className="mini-titre">Facture</span>
              </div>
              <span className="petit">
                {prochainNumero} · {dateFr(date)}
              </span>
              <div className="mini-client">
                <span className="fort">{devis.client_nom}</span>
              </div>
              <div className="mini-ligne entete">
                <span>Désignation</span>
                <span>Total</span>
              </div>
              {apercu.map((a) => (
                <div key={a.nom} className="mini-ligne">
                  <span>{a.nom}</span>
                  <span className="fort">{da(a.montant)}</span>
                </div>
              ))}
              <div className="mini-ligne total">
                <span>Total</span>
                <span>{da(apercu.reduce((s, a) => s + a.montant, 0))}</span>
              </div>
              <span className="petit">Arrêtée à la somme de {enDinars(apercu.reduce((s, a) => s + a.montant, 0))}.</span>
            </div>
          </div>
        </div>
        <p className="petit">
          « Émettre » valide {tranches > 1 ? 'les factures : elles prennent leur numéro' : 'la facture : elle prend son numéro'} et compte dans ton chiffre
          d’affaires. Pour {tranches > 1 ? 'en changer une' : 'la changer'} ensuite : « Corriger ».
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={`/devis/${devis.id}`} className={classeBouton()}>
            Annuler
          </Link>
          <ApercuPdf href={lienPdf} nom={`Aperçu de la facture ${prochainNumero}`} />
          <button type="submit" className={classeBouton('principal')} disabled={enCours || !juste || bloque}>
            <Icone nom="coche" />
            {tranches > 1 ? `Émettre les ${tranches} factures` : `Émettre la facture ${prochainNumero}`}
          </button>
        </div>
      </form>
    </div>
  )
}
