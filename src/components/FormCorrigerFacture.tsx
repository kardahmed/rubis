'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { corrigerFacture } from '@/app/(app)/factures/actions'
import { dateFr } from '@/lib/calculs'
import { da, lireMontant, nombre } from '@/lib/format'
import type { Activite } from '@/lib/types'
import { Champ, Icone, Message, classeBouton } from './ui'

type Props = {
  facture: { id: string; numero: string; client_nom: string; total: number; date: string; paye: number }
  // Devis d'origine : son total suit l'écart de la facture corrigée.
  devis: { numero: string; total: number } | null
  activites: Activite[]
  // Montant de départ de chaque activité (vide : non cochée).
  depart: string[]
  defauts: { date: string; echeance: string }
  prochainFacture: string
  prochainAvoir: string
}

// Corriger une facture émise : on saisit la facture juste ; Rubis l'annule par un avoir et émet la nouvelle, d'un coup.
export function FormCorrigerFacture({ facture, devis, activites, depart, defauts, prochainFacture, prochainAvoir }: Props) {
  const [etat, action, enCours] = useActionState(corrigerFacture, {})
  const [coches, setCoches] = useState<boolean[]>(() => depart.map((m) => m !== ''))
  const [sommes, setSommes] = useState<string[]>(depart)
  const [date, setDate] = useState(defauts.date)
  const [echeance, setEcheance] = useState(defauts.echeance)

  const choisies = activites.map((a, i) => ({ ...a, montant: coches[i] ? lireMontant(sommes[i]) : 0 })).filter((a) => a.montant > 0)
  const total = choisies.reduce((s, a) => s + a.montant, 0)
  const juste = choisies.length > 0 && total >= facture.paye

  return (
    <div className="facturer etroit">
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Corriger la facture {facture.numero}</h1>
        <p className="sous">
          {facture.client_nom} · {da(facture.total)}, émise le {dateFr(facture.date)}
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="facture_id" value={facture.id} />
        <input type="hidden" name="activites" value={JSON.stringify(choisies.map((a) => ({ code: a.code, montant: a.montant })))} />
        <fieldset className="champ">
          <legend>La facture corrigée</legend>
          <div className="pile" style={{ gap: 8 }}>
            {activites.map((a, i) => (
              <div key={a.code || a.nom} className={`activite${coches[i] ? ' choisie' : ''}`}>
                <label className="activite-nom">
                  <input type="checkbox" checked={coches[i]} onChange={(e) => setCoches((l) => l.map((x, j) => (j === i ? e.target.checked : x)))} />
                  <span className="deux-lignes">
                    <span className="fort">{a.nom}</span>
                    {a.code && <span className="petit">Code {a.code}</span>}
                  </span>
                </label>
                <div className="unite" style={{ width: 150 }}>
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
        </fieldset>
        <div className="rangee" style={{ gap: 12, alignItems: 'flex-end' }}>
          <div className="champ">
            <label htmlFor="date">Date de la facture corrigée</label>
            <input id="date" name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="champ">
            <label htmlFor="echeance">Échéance</label>
            <input id="echeance" name="echeance" type="date" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
          </div>
        </div>
        <Champ id="motif" label="Motif (facultatif)" maxLength={200} />
        <div className="encart pile" style={{ gap: 8, alignItems: 'stretch' }}>
          <div className="cle-valeur">
            <span>Avoir {prochainAvoir}</span>
            <span>
              annule {facture.numero} : − {da(facture.total)}
            </span>
          </div>
          <div className="cle-valeur">
            <span>Nouvelle facture {prochainFacture}</span>
            <span className="fort">{da(total)}</span>
          </div>
          {devis && total > 0 && total !== facture.total && (
            <div className="cle-valeur">
              <span>Devis {devis.numero}</span>
              <span>mis à jour : {da(devis.total + total - facture.total)}</span>
            </div>
          )}
          <div className="cle-valeur">
            <span>Paiements et frais</span>
            <span style={{ color: 'var(--vert)' }}>passent sur {prochainFacture}</span>
          </div>
        </div>
        {total > 0 && total < facture.paye && (
          <Message genre="erreur">Le client a déjà payé {da(facture.paye)} : la facture corrigée ne peut pas faire moins.</Message>
        )}
        <p className="petit">
          Une facture émise ne se modifie pas : Rubis l’annule par un avoir et émet la nouvelle, avec leurs propres numéros et PDF.
          {total > 0 && total !== facture.total ? ` Écart avec l’ancienne : ${total > facture.total ? '+' : '−'} ${nombre(Math.abs(total - facture.total))} DA.` : ''}
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={`/factures/${facture.id}`} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || !juste}>
            <Icone nom="coche" />
            Corriger la facture
          </button>
        </div>
      </form>
    </div>
  )
}
