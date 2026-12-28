'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Champ, Icone, Segment, classeBouton } from './ui'

// Les périodes de la fenêtre (maquettes validées par Ahmad le 27/12/2026), et leur clé dans l'adresse du PDF.
const PERIODES: [string, string][] = [
  ['mois', 'Ce mois'],
  ['mois-der', 'Le mois dernier'],
  ['max', 'Depuis le début'],
  ['dates', 'Dates au choix'],
]

// « Télécharger le rapport », depuis l'espace : la période, des dates au choix, et la société pour un groupe (ou toutes).
// Le PDF s'ouvre dans un nouvel onglet ; la fenêtre reste ouverte pour en télécharger un autre.
export function FenetreRapport({
  sous,
  action,
  retour,
  societes,
  choisie,
  jour,
}: {
  sous: string
  action: string
  retour: string
  societes: { id: string; nom: string }[]
  choisie: string
  jour: string
}) {
  const [periode, setPeriode] = useState('mois')
  const [du, setDu] = useState(`${jour.slice(0, 8)}01`)
  return (
    <>
      <div>
        <h1>Télécharger le rapport</h1>
        <p className="sous">{sous}</p>
      </div>
      <form action={action} method="get" target="_blank">
        <Segment nom="periode" label="Période" options={PERIODES} valeur={periode} surChoix={setPeriode} />
        {periode === 'dates' && (
          <div className="rangee">
            <Champ id="du" label="Du" type="date" required max={jour} value={du} onChange={(e) => setDu(e.target.value)} />
            <Champ id="au" label="Au" type="date" required min={du} max={jour} defaultValue={jour} />
          </div>
        )}
        {societes.length > 1 && (
          <div className="rangee">
            <div className="champ">
              <label htmlFor="societe">Société</label>
              <select className="choix" id="societe" name="societe" defaultValue={choisie}>
                <option value="">Toutes les sociétés</option>
                {societes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nom}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        <div className="actions">
          <Link href={retour} className={classeBouton()} data-retour="">
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')}>
            <Icone nom="telecharger" />
            Télécharger le PDF
          </button>
        </div>
      </form>
    </>
  )
}
