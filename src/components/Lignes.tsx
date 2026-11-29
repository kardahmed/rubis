'use client'

import { useState } from 'react'
import { calculerLigne, ecrireRemise } from '@/lib/calculs'
import { da, nombre } from '@/lib/format'
import type { Ligne, Service } from '@/lib/types'
import { Icone, classeBouton } from './ui'

// Une ligne en cours de saisie : les champs restent du texte tant qu'on tape.
export type LigneSaisie = {
  cle: number
  service_id: string | null
  designation: string
  description: string
  quantite: string
  unite: string
  prix: string
  remise: string
}

export const versSaisie = (lignes: Ligne[]): LigneSaisie[] =>
  lignes.map((l, i) => ({
    cle: i,
    service_id: l.service_id,
    designation: l.designation,
    description: l.description,
    quantite: String(l.quantite).replace('.', ','),
    unite: l.unite,
    prix: nombre(l.prix_unitaire),
    remise: ecrireRemise(l.remise_type, l.remise_valeur),
  }))

export const depuisService = (s: Service, cle: number): LigneSaisie => ({
  cle,
  service_id: s.id,
  designation: s.nom,
  description: s.description,
  quantite: '1',
  unite: s.facturation === 'mois' ? 'mois' : '',
  prix: nombre(s.prix),
  remise: '',
})

// Tableau des services d'un devis ou d'une facture : quantité, prix unitaire et remise se modifient en place.
export function TableLignes({
  lignes,
  changer,
  retirer,
  fige,
}: {
  lignes: LigneSaisie[]
  changer: (cle: number, champ: 'quantite' | 'prix' | 'remise', valeur: string) => void
  retirer: (cle: number) => void
  fige?: boolean
}) {
  if (!lignes.length) return <p className="sous">Aucun service pour l’instant. Ajoute-en un depuis ton catalogue.</p>
  return (
    <div className="tableau serre bloc">
      <table style={{ minWidth: 620 }}>
        <thead>
          <tr>
            <th scope="col">Service</th>
            <th scope="col" className="num" style={{ width: 110 }}>
              Quantité
            </th>
            <th scope="col" className="num" style={{ width: 132 }}>
              Prix unitaire (DA)
            </th>
            <th scope="col" className="num" style={{ width: 100 }}>
              Remise
            </th>
            <th scope="col" className="num" style={{ width: 116 }}>
              Total
            </th>
            {!fige && <th scope="col" aria-label="Retirer" style={{ width: 60 }} />}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => {
            const c = calculerLigne(l)
            return (
              <tr key={l.cle}>
                <td>
                  <div className="deux-lignes">
                    <span className="fort">{l.designation}</span>
                    {l.description && <span className="petit">{l.description}</span>}
                  </div>
                </td>
                <td>
                  {l.unite ? (
                    <div className="unite">
                      <input
                        className="droite"
                        aria-label={`Quantité, ${l.designation}`}
                        inputMode="decimal"
                        value={l.quantite}
                        disabled={fige}
                        onChange={(e) => changer(l.cle, 'quantite', e.target.value)}
                      />
                      <span>{l.unite}</span>
                    </div>
                  ) : (
                    <input
                      className="saisie droite"
                      style={{ minWidth: 70 }}
                      aria-label={`Quantité, ${l.designation}`}
                      inputMode="decimal"
                      value={l.quantite}
                      disabled={fige}
                      onChange={(e) => changer(l.cle, 'quantite', e.target.value)}
                    />
                  )}
                </td>
                <td>
                  <input
                    className="saisie droite"
                    style={{ minWidth: 100 }}
                    aria-label={`Prix unitaire, ${l.designation}`}
                    inputMode="numeric"
                    value={l.prix}
                    disabled={fige}
                    onChange={(e) => changer(l.cle, 'prix', e.target.value)}
                  />
                </td>
                <td>
                  <input
                    className="saisie droite"
                    style={{ minWidth: 70 }}
                    aria-label={`Remise en % ou en DA, ${l.designation}`}
                    placeholder="% ou DA"
                    value={l.remise}
                    disabled={fige}
                    onChange={(e) => changer(l.cle, 'remise', e.target.value)}
                  />
                </td>
                <td className="num">
                  {c.remise > 0 ? (
                    <div className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                      <span className="petit barre">{da(c.brut)}</span>
                      <span className="fort">{da(c.net)}</span>
                    </div>
                  ) : (
                    <span className="fort">{da(c.net)}</span>
                  )}
                </td>
                {!fige && (
                  <td>
                    <button type="button" className="btn-icone" aria-label={`Retirer ${l.designation}`} onClick={() => retirer(l.cle)}>
                      <Icone nom="croix" />
                    </button>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// Recherche dans le catalogue et ajout d'un service en un clic.
export function AjoutServices({
  services,
  pris,
  ajouter,
}: {
  services: Service[]
  pris: (string | null)[]
  ajouter: (s: Service) => void
}) {
  const [mot, setMot] = useState('')
  const filtre = mot.trim().toLowerCase()
  const proposes = services
    .filter((s) => !pris.includes(s.id))
    .filter((s) => !filtre || s.nom.toLowerCase().includes(filtre))
    .slice(0, 6)
  return (
    <div className="ajouts">
      <div className="recherche controle">
        <Icone nom="recherche" />
        <input
          type="search"
          aria-label="Ajouter un service du catalogue"
          placeholder="Ajouter un service du catalogue"
          value={mot}
          onChange={(e) => setMot(e.target.value)}
        />
      </div>
      {proposes.map((s) => (
        <button
          key={s.id}
          type="button"
          className={classeBouton('secondaire', 'bas')}
          onClick={() => {
            ajouter(s)
            setMot('')
          }}
        >
          <Icone nom="plus" />
          {s.nom}
        </button>
      ))}
      {services.length === 0 && <span className="sous">Ton catalogue est vide. Crée d’abord un service.</span>}
    </div>
  )
}
