'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { facturerDevis } from '@/app/(app)/factures/actions'
import { enDinars } from '@/lib/calculs'
import { repartir } from '@/lib/codes-services'
import { controlerFacture, type Reperes } from '@/lib/controles'
import { da, lireMontant, nombre } from '@/lib/format'
import type { Activite, Client, ModePaiement } from '@/lib/types'
import { ApercuPdf } from './ApercuPdf'
import { Verification } from './EditeurFacture'
import { Icone, Message, classeBouton } from './ui'

type Props = {
  devis: { id: string; numero: string; client_id: string; client_nom: string; total: number }
  // Ce qui reste à facturer : tout le devis, ou moins si des factures existent déjà.
  reste: number
  // Les activités de la carte d'auto-entrepreneur : ce sont les lignes des factures.
  activites: Activite[]
  // La part de chaque activité, depuis les codes des services du devis : les activités se remplissent seules (10/12/2026).
  parts?: number[]
  // Les sociétés du groupe du client (la sienne d'abord) : le client choisit laquelle est facturée.
  societes: Client[]
  emetteur: string
  reperes: Reperes
  prochainNumero: string
  defauts: { date: string; echeance: string; mode: ModePaiement }
}

type FactureSaisie = { cle: number; client: string; montant: string; coches: boolean[]; sommes: string[]; auto: boolean }

const MODES: [ModePaiement, string][] = [
  ['virement', 'Virement'],
  ['cheque', 'Chèque'],
  ['especes', 'Espèces'],
]

// Fenêtre « Devis accepté : facturer » (maquette « Diviser la facture » validée le 09/12/2026) : autant de factures
// que tu veux, chacune avec sa société du groupe, son montant (la dernière prend la différence) et ses activités.
export function FormFacturerDevis({ devis, reste, activites, parts, societes, emetteur, reperes, prochainNumero, defauts }: Props) {
  const [etat, action, enCours] = useActionState(facturerDevis, {})
  const entier = reste === devis.total
  const avecParts = !!parts && parts.some((p) => p > 0)
  const nouvelle = (cle: number, montant: number, client = devis.client_id): FactureSaisie =>
    avecParts
      ? // Rempli depuis les codes du devis : chaque activité prend sa part du montant de la facture.
        { cle, client, montant: nombre(montant), coches: parts!.map((p) => p > 0), sommes: activites.map(() => ''), auto: true }
      : {
          cle,
          client,
          montant: nombre(montant),
          // Par défaut, tout sur la première activité de la carte (celle de la déclaration).
          coches: activites.map((_, i) => i === 0),
          sommes: activites.map((_, i) => (i === 0 ? nombre(montant) : '')),
          auto: false,
        }
  const [factures, setFactures] = useState<FactureSaisie[]>(() => [nouvelle(0, reste)])
  const [suivante, setSuivante] = useState(1)
  const [date, setDate] = useState(defauts.date)
  const [echeance, setEcheance] = useState(defauts.echeance)
  const [mode, setMode] = useState<ModePaiement>(defauts.mode)

  // La dernière facture prend la différence avec ce qui reste à facturer.
  const derniere = factures.length - 1
  const montants = factures.map((f, i) => (i === derniere ? reste - factures.slice(0, -1).reduce((s, x) => s + lireMontant(x.montant), 0) : lireMontant(f.montant)))
  // Une activité seule suit le montant de sa facture : rien à ressaisir quand la dernière change.
  const auto = (f: FactureSaisie, i: number) => repartir(Math.max(0, montants[i]), parts!.map((p, k) => (f.coches[k] ? p : 0)))
  const valeurs = factures.map((f, i) => {
    const cochees = activites.map((a, k) => ({ ...a, k })).filter((a) => f.coches[a.k])
    if (f.auto && avecParts) return auto(f, i)
    return activites.map((_, k) => (f.coches[k] ? (cochees.length === 1 ? montants[i] : lireMontant(f.sommes[k])) : 0))
  })
  const lignes = factures.map((_, i) => activites.map((a, k) => ({ ...a, montant: valeurs[i][k] })).filter((a) => a.montant > 0))
  // Toucher une activité à la main arrête le remplissage automatique de cette facture.
  const manuel = (x: FactureSaisie, i: number): FactureSaisie => (x.auto ? { ...x, auto: false, sommes: valeurs[i].map((v, k) => (x.coches[k] ? nombre(v) : '')) } : x)
  const totauxActivites = lignes.map((l) => l.reduce((s, a) => s + a.montant, 0))
  const facturesJustes = montants.every((m, i) => m > 0 && totauxActivites[i] === m && lignes[i].length > 0)

  const total = montants.reduce((s, m) => s + m, 0)
  const juste = facturesJustes && total === reste
  const controles = controlerFacture(reperes, societes.find((s) => s.id === factures[0].client), date, reste, prochainNumero).filter((c) => c.genre !== 'ok')
  const bloque = controles.some((c) => c.genre === 'bloque')

  const changer = (cle: number, f: (x: FactureSaisie) => FactureSaisie) => setFactures((l) => l.map((x) => (x.cle === cle ? f(x) : x)))
  const ajouter = () => {
    // La nouvelle facture devient la dernière : elle prend ce qui manque ; l'ancienne dernière garde son montant actuel.
    setFactures((l) => [...l.map((x, i) => (i === l.length - 1 ? { ...x, montant: nombre(Math.max(montants[i], 0)) } : x)), nouvelle(suivante, 0)])
    setSuivante((n) => n + 1)
  }
  const retirer = (cle: number) => setFactures((l) => (l.length > 1 ? l.filter((x) => x.cle !== cle) : l))

  const lienPdf = `/devis/${devis.id}/apercu-facture?${new URLSearchParams({
    date,
    echeance,
    mode,
    client: factures[0].client,
    lignes: JSON.stringify(lignes[0].map((a) => [a.nom, a.code, a.montant])),
  })}`

  return (
    <div className="facturer etroit">
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">{entier ? 'Devis accepté : facturer' : 'Facturer le reste'}</h1>
        <p className="sous">
          {devis.numero}, {devis.client_nom} · {da(reste)}
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="devis_id" value={devis.id} />
        <input
          type="hidden"
          name="factures"
          value={JSON.stringify(factures.map((f, i) => ({ client_id: f.client, montant: montants[i], activites: lignes[i].map((a) => ({ code: a.code, montant: a.montant })) })))}
        />
        {factures.map((f, i) => {
          const auto = factures.length > 1 && i === derniere
          return (
            <fieldset key={f.cle} className="facture-part">
              <div className="ligne entre">
                <legend className="fort">Facture {i + 1}</legend>
                <span className="ligne" style={{ gap: 14 }}>
                  {auto && (
                    <span className="petit" style={{ color: 'var(--vert)', fontWeight: 700 }}>
                      La différence, calculée toute seule
                    </span>
                  )}
                  {factures.length > 1 && (
                    <button type="button" className="btn nu" onClick={() => retirer(f.cle)}>
                      <Icone nom="croix" taille={14} />
                      Retirer
                    </button>
                  )}
                </span>
              </div>
              <div className="rangee" style={{ gap: 12, alignItems: 'flex-end' }}>
                <div className="champ" style={{ flex: '1 1 260px' }}>
                  <label htmlFor={`societe-${f.cle}`}>Société facturée</label>
                  <select id={`societe-${f.cle}`} className="choix" value={f.client} onChange={(e) => changer(f.cle, (x) => ({ ...x, client: e.target.value }))}>
                    {societes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nom}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="champ" style={{ flex: '0 1 190px' }}>
                  <label htmlFor={`montant-${f.cle}`}>Montant</label>
                  <div className="unite">
                    <input
                      id={`montant-${f.cle}`}
                      className="droite"
                      inputMode="numeric"
                      value={auto ? nombre(montants[i]) : f.montant}
                      readOnly={auto}
                      onChange={(e) => changer(f.cle, (x) => ({ ...x, montant: e.target.value }))}
                    />
                    <span>DA</span>
                  </div>
                </div>
              </div>
              <span className="petit">
                Activités sur cette facture{f.auto && avecParts ? ' · remplies depuis les codes du devis' : ''}
              </span>
              <div className="pile" style={{ gap: 6 }}>
                {activites.map((a, k) => {
                  const seule = f.coches[k] && f.coches.filter(Boolean).length === 1
                  return (
                    <div key={a.code || a.nom} className={`activite${f.coches[k] ? ' choisie' : ''}`}>
                      <label className="activite-nom">
                        <input
                          type="checkbox"
                          checked={f.coches[k]}
                          onChange={(e) => changer(f.cle, (x) => ({ ...manuel(x, i), coches: x.coches.map((c, j) => (j === k ? e.target.checked : c)) }))}
                        />
                        <span>
                          <span className="fort">{a.nom}</span>
                          {a.code && <span className="petit"> · {a.code}</span>}
                        </span>
                      </label>
                      <div className="unite" style={{ width: 150 }}>
                        <input
                          className="droite"
                          inputMode="numeric"
                          aria-label={`Montant pour ${a.nom}, facture ${i + 1}`}
                          value={!f.coches[k] ? '' : seule ? nombre(montants[i]) : f.auto ? nombre(valeurs[i][k]) : f.sommes[k]}
                          placeholder="—"
                          disabled={!f.coches[k]}
                          readOnly={seule}
                          onChange={(e) => changer(f.cle, (x) => {
                            const y = manuel(x, i)
                            return { ...y, sommes: y.sommes.map((s, j) => (j === k ? e.target.value : s)) }
                          })}
                        />
                        <span>DA</span>
                      </div>
                    </div>
                  )
                })}
              </div>
              <p className="remarque" style={{ fontWeight: 600, color: totauxActivites[i] === montants[i] && montants[i] > 0 ? 'var(--vert)' : 'var(--sombre)' }}>
                <Icone nom={totauxActivites[i] === montants[i] && montants[i] > 0 ? 'coche' : 'alerte'} taille={16} />
                <span>
                  {montants[i] <= 0
                    ? 'Le montant de cette facture doit dépasser 0 DA.'
                    : `Activités : ${da(totauxActivites[i])}${totauxActivites[i] === montants[i] ? ', égal au montant de la facture' : `, pour ${da(montants[i])} à facturer`}`}
                </span>
              </p>
            </fieldset>
          )
        })}
        <div>
          <button type="button" className={classeBouton()} onClick={ajouter}>
            <Icone nom="plus" />
            Ajouter une facture
          </button>
        </div>
        <div className={`verification ${juste ? 'ok' : 'attention'}`}>
          <Icone nom={juste ? 'coche' : 'alerte'} />
          <div>
            <span className="titre">Total des factures : {da(total)}</span>
            <span>
              {total === reste ? `Égal ${entier ? 'au montant du devis' : 'au reste à facturer'}.` : `Il faut ${da(reste)}.`} Autant de factures que tu veux : quand tu changes un montant, la
              dernière prend la différence.
            </span>
          </div>
        </div>
        <div className="rangee" style={{ gap: 12, alignItems: 'flex-end' }}>
          <div className="champ">
            <label htmlFor="date">Date des factures</label>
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
        <p className="petit">
          {societes.length > 1 ? 'Les sociétés proposées sont celles du groupe du client. ' : ''}« Émettre » valide les factures : chacune prend son numéro et compte dans ton
          chiffre d’affaires ({emetteur}). Arrêtée à la somme de {enDinars(total)}.
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={`/devis/${devis.id}`} className={classeBouton()}>
            Annuler
          </Link>
          <ApercuPdf href={lienPdf} nom={`Aperçu de la facture ${prochainNumero}`} label={factures.length > 1 ? 'Voir la facture 1' : 'Voir le PDF'} />
          <button type="submit" className={classeBouton('principal')} disabled={enCours || !juste || bloque}>
            <Icone nom="coche" />
            {factures.length > 1 ? `Émettre les ${factures.length} factures` : `Émettre la facture ${prochainNumero}`}
          </button>
        </div>
      </form>
    </div>
  )
}
