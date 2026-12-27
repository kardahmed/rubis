'use client'

import { useState } from 'react'
import { calculerLigne, dateFr, ecrireRemise } from '@/lib/calculs'
import { da, nombre } from '@/lib/format'
import type { DernierPrix, Ligne, Service } from '@/lib/types'
import type { MarqueLigne } from '@/lib/versions'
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
  // Prix repris du dernier devis de ce client (27/12/2026) : « Dernier prix » s'affiche tant qu'on ne le change pas.
  repris?: { prix: string; source: string }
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

// Le prix dépend du client : il ne vient plus du catalogue (26/12/2026). Il vient du dernier devis de ce client,
// avec sa description (27/12/2026) ; un service jamais vendu à ce client garde un prix vide et la description du catalogue.
export const depuisService = (s: Service, cle: number, dernier?: DernierPrix): LigneSaisie => ({
  cle,
  service_id: s.id,
  designation: s.nom,
  description: dernier ? dernier.description : s.description,
  quantite: '1',
  unite: s.facturation === 'mois' ? 'mois' : '',
  prix: dernier ? nombre(dernier.prix) : '',
  remise: '',
  ...(dernier ? { repris: { prix: nombre(dernier.prix), source: `${dernier.numero} du ${dateFr(dernier.date)}` } } : {}),
})

// Ligne libre, saisie à la main sur un brouillon de facture.
export const ligneLibre = (cle: number): LigneSaisie => ({
  cle,
  service_id: null,
  designation: '',
  description: '',
  quantite: '1',
  unite: '',
  prix: '',
  remise: '',
})

// Tableau des services d'un devis ou d'une facture : quantité, prix unitaire et remise se modifient en place.
// Avec `libre` (brouillon de facture), la désignation et la description se modifient aussi.
// `marques` (devis déjà envoyé) : les lignes changées depuis la dernière version envoyée, par clé de ligne.
export function TableLignes({
  lignes,
  changer,
  retirer,
  fige,
  prixFige,
  libre,
  marques,
  codes,
}: {
  lignes: LigneSaisie[]
  // Code du service de chaque ligne (service_id → 020306-01), affiché devant la ligne (10/12/2026).
  codes?: Map<string, string>
  changer: (cle: number, champ: 'quantite' | 'prix' | 'remise' | 'designation' | 'description', valeur: string) => void
  retirer: (cle: number) => void
  fige?: boolean
  // Les textes se changent, pas les quantités, prix ni remises (facture issue d'un devis).
  prixFige?: boolean
  libre?: boolean
  marques?: Record<number, MarqueLigne>
}) {
  const bloque = fige || prixFige
  if (!lignes.length)
    return <p className="sous">{libre ? 'Aucune ligne pour l’instant.' : 'Aucun service pour l’instant. Ajoute-en un depuis ton catalogue.'}</p>
  return (
    <div className="tableau serre bloc">
      <table className="lignes" style={{ minWidth: 640 }}>
        <thead>
          <tr>
            <th scope="col">{libre ? 'Désignation' : 'Service'}</th>
            <th scope="col" className="num" style={{ width: 96 }}>
              Quantité
            </th>
            <th scope="col" className="num" style={{ width: 120 }}>
              Prix unitaire (DA)
            </th>
            <th scope="col" className="num" style={{ width: 100 }}>
              Remise
            </th>
            <th scope="col" className="num" style={{ width: 116 }}>
              Total
            </th>
            {!bloque && <th scope="col" aria-label="Retirer" style={{ width: 60 }} />}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => {
            const c = calculerLigne(l)
            const marque = marques?.[l.cle]
            return (
              <tr key={l.cle}>
                <td>
                  {codes && l.service_id && codes.get(l.service_id) && (
                    <span className="petit" style={{ display: 'block', fontVariantNumeric: 'tabular-nums', marginBottom: 4 }}>
                      {codes.get(l.service_id)}
                    </span>
                  )}
                  {libre && !fige ? (
                    <div className="pile" style={{ gap: 6 }}>
                      <input
                        className="saisie"
                        aria-label="Désignation"
                        placeholder="Désignation"
                        maxLength={160}
                        value={l.designation}
                        onChange={(e) => changer(l.cle, 'designation', e.target.value)}
                      />
                      <input
                        className="saisie"
                        aria-label={`Description, ${l.designation || 'ligne'}`}
                        placeholder="Description (facultative)"
                        maxLength={300}
                        value={l.description}
                        onChange={(e) => changer(l.cle, 'description', e.target.value)}
                      />
                    </div>
                  ) : (
                    <div className="deux-lignes">
                      <span className="nom-ligne">
                        <span className="fort">{l.designation}</span>
                        {marque && <span className="marque-ligne">{marque.etat === 'ajoute' ? 'Ajouté' : 'Modifié'}</span>}
                      </span>
                      {l.description && <span className="petit">{l.description}</span>}
                    </div>
                  )}
                </td>
                <td>
                  {l.unite ? (
                    <div className="unite">
                      <input
                        className="droite"
                        aria-label={`Quantité, ${l.designation}`}
                        inputMode="decimal"
                        value={l.quantite}
                        disabled={bloque}
                        onChange={(e) => changer(l.cle, 'quantite', e.target.value)}
                      />
                      <span>{l.unite}</span>
                    </div>
                  ) : (
                    <input
                      className="saisie droite"
                      aria-label={`Quantité, ${l.designation}`}
                      inputMode="decimal"
                      value={l.quantite}
                      disabled={bloque}
                      onChange={(e) => changer(l.cle, 'quantite', e.target.value)}
                    />
                  )}
                </td>
                <td>
                  <input
                    className="saisie droite"
                    aria-label={`Prix unitaire, ${l.designation}`}
                    inputMode="numeric"
                    value={l.prix}
                    disabled={bloque}
                    onChange={(e) => changer(l.cle, 'prix', e.target.value)}
                  />
                  {marque?.prixAvant !== undefined && <span className="avant">Avant : {nombre(marque.prixAvant)}</span>}
                  {l.repris && l.prix === l.repris.prix && (
                    <span className="repris" title={`Repris du devis ${l.repris.source}`}>
                      Dernier prix
                    </span>
                  )}
                </td>
                <td>
                  <input
                    className="saisie droite"
                    aria-label={`Remise en % ou en DA, ${l.designation}`}
                    placeholder="% ou DA"
                    value={l.remise}
                    disabled={bloque}
                    onChange={(e) => changer(l.cle, 'remise', e.target.value)}
                  />
                </td>
                <td className="num">
                  {c.remise > 0 || marque?.netAvant !== undefined ? (
                    <div className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                      {c.remise > 0 && <span className="petit barre">{da(c.brut)}</span>}
                      <span className="fort">{da(c.net)}</span>
                      {marque?.netAvant !== undefined && (
                        <span className="petit barre">
                          <span className="hors-ecran">Avant : </span>
                          {da(marque.netAvant)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="fort">{da(c.net)}</span>
                  )}
                </td>
                {!bloque && (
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
