'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { facturerDevis } from '@/app/(app)/factures/actions'
import { LIGNE_UNIQUE, tranchesParDefaut } from '@/lib/calculs'
import { da, lireMontant, nombre } from '@/lib/format'
import { Champ, Icone, Message, classeBouton } from './ui'

type Props = {
  devis: { id: string; numero: string; client_nom: string; total: number; acompte_pct: number }
  ligne?: { designation: string; description: string }
  // Ce qui reste à facturer : tout le devis, ou moins si des factures existent déjà.
  reste: number
}

// « 50 », « 33,33 »
const pourcent = (montant: number, total: number) => String(Math.round((montant / total) * 10000) / 100).replace('.', ',')

// Choix à quelques options, tenu par l'état du formulaire (il ne revient pas en arrière après un envoi).
function Choix({
  nom,
  label,
  options,
  valeur,
  surChoix,
}: {
  nom: string
  label: string
  options: [string, string][]
  valeur: string
  surChoix: (valeur: string) => void
}) {
  return (
    <fieldset className="champ">
      <legend>{label}</legend>
      <div className="segment controle">
        {options.map(([v, l]) => (
          <label key={v}>
            <input type="radio" name={nom} value={v} checked={v === valeur} onChange={() => surChoix(v)} />
            {l}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// Fenêtre « Facturer ce devis » : nombre de tranches, part de chacune, et ce qui est écrit sur chaque facture.
export function FormFacturerDevis({ devis, ligne, reste }: Props) {
  const [etat, action, enCours] = useActionState(facturerDevis, {})
  const entier = reste === devis.total
  // Deux tranches reprennent l'acompte du devis ; le reste d'un devis déjà facturé en partie part en une fois.
  const acompte = entier ? devis.acompte_pct : 0
  const depart = acompte > 0 && acompte < 100 ? 2 : 1
  const proposes = (n: number) => tranchesParDefaut(reste, n, acompte)

  const [tranches, setTranches] = useState(depart)
  const [montants, setMontants] = useState<string[]>(() => proposes(depart).map(nombre))
  const [parts, setParts] = useState<string[]>(() => proposes(depart).map((m) => pourcent(m, reste)))
  const [mode, setMode] = useState<'unique' | 'detail'>('unique')
  const [designation, setDesignation] = useState(ligne?.designation || LIGNE_UNIQUE.designation)
  const [description, setDescription] = useState(ligne?.description || LIGNE_UNIQUE.description)

  const valeurs = montants.map(lireMontant)
  const somme = valeurs.reduce((a, m) => a + m, 0)
  const ecart = reste - somme
  const juste = ecart === 0 && valeurs.every((m) => m > 0)
  const repris = tranches === 2 && depart === 2 && valeurs.join() === proposes(2).join()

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

  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">{entier ? 'Facturer ce devis' : 'Facturer le reste'}</h1>
        <p className="sous">
          Devis {devis.numero}, {devis.client_nom}
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="devis_id" value={devis.id} />
        <input type="hidden" name="montants" value={JSON.stringify(valeurs)} />
        <div className="encart">
          <span className="fort">{entier ? 'Montant du devis' : 'Reste à facturer'}</span>
          <span className="montant">{da(reste)}</span>
        </div>
        <Choix
          nom="nombre"
          label="Nombre de tranches"
          options={[
            ['1', '1'],
            ['2', '2'],
            ['3', '3'],
            ['4', '4'],
          ]}
          valeur={String(tranches)}
          surChoix={(v) => changerNombre(Number(v))}
        />
        <div className="pile">
          {valeurs.map((_, i) => (
            <div key={i} className="rangee" style={{ alignItems: 'flex-end', gap: 12 }}>
              <div className="fort" style={{ flex: '1 1 100px', minWidth: 0, display: 'flex', alignItems: 'center', height: 44 }}>
                Tranche {i + 1}
              </div>
              <div className="champ" style={{ flex: '0 1 120px' }}>
                <label htmlFor={`part-${i}`}>Part</label>
                <div className="unite">
                  <input id={`part-${i}`} className="droite" inputMode="decimal" value={parts[i]} onChange={(e) => changerPart(i, e.target.value)} />
                  <span>%</span>
                </div>
              </div>
              <div className="champ" style={{ flex: '0 1 200px' }}>
                <label htmlFor={`montant-${i}`}>Montant</label>
                <div className="unite">
                  <input id={`montant-${i}`} className="droite" inputMode="numeric" value={montants[i]} onChange={(e) => changerMontant(i, e.target.value)} />
                  <span>DA</span>
                </div>
              </div>
            </div>
          ))}
          <p className="remarque" style={{ fontWeight: 600, color: juste ? 'var(--vert)' : 'var(--sombre)' }}>
            <Icone nom={juste ? 'coche' : 'alerte'} taille={16} />
            <span>
              Total des tranches : {da(somme)}
              {ecart === 0
                ? `, égal ${entier ? 'au montant du devis' : 'au reste à facturer'}.`
                : ecart > 0
                  ? `. Il manque ${da(ecart)}.`
                  : `. Il y a ${da(-ecart)} de trop.`}
            </span>
          </p>
          {repris && <p className="petit">Répartition reprise des conditions du devis : acompte de {acompte}&nbsp;%.</p>}
        </div>
        <Choix
          nom="mode"
          label="Sur chaque facture"
          options={[
            ['unique', 'Une seule ligne'],
            ['detail', 'Le détail du devis'],
          ]}
          valeur={mode}
          surChoix={(v) => setMode(v === 'detail' ? 'detail' : 'unique')}
        />
        {mode === 'unique' ? (
          <>
            <Champ id="designation" label="Désignation" maxLength={160} value={designation} onChange={(e) => setDesignation(e.target.value)} />
            <Champ id="description" label="Description" maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} />
          </>
        ) : (
          tranches > 1 && <p className="note">Chaque ligne du devis est partagée entre les tranches, au prorata de leur montant.</p>
        )}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>
            {tranches > 1 ? `Rubis crée ${tranches} brouillons, que tu peux encore modifier.` : 'Rubis crée un brouillon, que tu peux encore modifier.'} Chaque facture
            prend son numéro quand tu la valides.
          </span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={`/devis/${devis.id}`} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || !juste}>
            <Icone nom="coche" />
            {tranches > 1 ? `Créer les ${tranches} brouillons` : 'Créer le brouillon'}
          </button>
        </div>
      </form>
    </>
  )
}
