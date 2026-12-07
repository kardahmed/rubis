'use client'

import Link from 'next/link'
import { useId, useState } from 'react'
import type { AudienceDuClient } from '@/lib/donnees-audiences'
import { Icone } from './ui'

const TYPES: Record<string, string> = { site: 'Visiteurs du site', interactions: 'Interactions', liste: 'Liste de clients', similaire: 'Similaire', autre: 'Autre' }
const nombre = (n: number) => n.toLocaleString('fr-FR').replace(/\s/g, ' ')
const taille = (a: AudienceDuClient) =>
  a.taille_haute && a.taille_haute <= 1000 ? 'moins de 1 000 personnes' : a.taille_basse && a.taille_haute ? `${nombre(a.taille_basse)} à ${nombre(a.taille_haute)} personnes` : ''

// Le choix des audiences d'un ad set : seulement celles rattachées au client, dans une liste qu'on ouvre et où l'on cherche.
// Le formulaire reçoit la liste des noms en JSON dans `name`, comme les autres étiquettes.
export function ChoixAudiences({
  name,
  label,
  defaut = [],
  options,
  exclu = false,
  lienCreer,
  onChange,
}: {
  name: string
  label: string
  defaut?: string[]
  options: AudienceDuClient[]
  exclu?: boolean
  lienCreer?: string
  onChange?: (liste: string[]) => void
}) {
  const [liste, setListeBrute] = useState(defaut)
  const [ouvert, setOuvert] = useState(false)
  const [cherche, setCherche] = useState('')
  const id = useId()
  const setListe = (l: string[]) => {
    setListeBrute(l)
    onChange?.(l)
  }
  const basculer = (nom: string) => setListe(liste.includes(nom) ? liste.filter((x) => x !== nom) : [...liste, nom].slice(0, 30))
  const visibles = options.filter((o) => o.nom.toLowerCase().includes(cherche.trim().toLowerCase()))
  return (
    <div className="champ choix-audiences">
      <label htmlFor={id}>{label}</label>
      <input type="hidden" name={name} value={JSON.stringify(liste)} />
      <div className={`zone-audiences${ouvert ? ' ouverte' : ''}`}>
        {liste.map((l) => (
          <span key={l} className={exclu ? 'puce-zone exclu' : 'puce-zone neutre'}>
            {l}
            <button type="button" onClick={() => setListe(liste.filter((x) => x !== l))} aria-label={`Retirer ${l}`}>
              <Icone nom="croix" taille={14} />
            </button>
          </span>
        ))}
        <button type="button" id={id} className="ouvrir-audiences" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
          {options.length ? 'Ajouter une audience' : 'Aucune audience pour ce client'}
        </button>
      </div>
      {ouvert && (
        <div className="panneau-audiences">
          <input className="saisie" placeholder="Chercher une audience" aria-label="Chercher une audience" value={cherche} onChange={(e) => setCherche(e.target.value)} />
          <ul>
            {visibles.map((o) => (
              <li key={o.nom}>
                <label>
                  <input type="checkbox" checked={liste.includes(o.nom)} onChange={() => basculer(o.nom)} />
                  <span className="deux-lignes">
                    <span className="fort">{o.nom}</span>
                    <span className="petit sous">{[TYPES[o.type] ?? 'Autre', taille(o)].filter(Boolean).join(', ')}</span>
                  </span>
                </label>
              </li>
            ))}
            {visibles.length === 0 && <li className="sous">Aucune audience ne correspond.</li>}
          </ul>
          <div className="ligne entre">
            <span className="petit sous">Les audiences de ce client seulement.</span>
            {lienCreer && (
              <Link href={lienCreer} className="lien">
                Créer une audience
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
