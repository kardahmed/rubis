'use client'

import { useEffect, useRef, useState } from 'react'
import { dateFr } from '@/lib/calculs'
import { activiteDuCode } from '@/lib/codes-services'
import { da } from '@/lib/format'
import type { Activite, DernierPrix, Service } from '@/lib/types'
import { Icone, classeBouton } from './ui'

// « Ajouter des services » dans le devis (maquette validée le 10/12/2026) : recherche par nom ou code, une activité
// ou toutes, plusieurs services cochés d'un coup. Le prix, la quantité et la description se changent ensuite dans le devis.
// Pas de prix dans le catalogue : il dépend du client et se met dans chaque devis (demandé le 26/12/2026).
// À droite de chaque service déjà vendu à ce client : son dernier prix et le devis d'où il vient (maquette validée le 27/12/2026).
export function ChoixServices({
  services,
  activites,
  derniers = {},
  ajouter,
}: {
  services: Service[]
  activites: Activite[]
  derniers?: Record<string, DernierPrix>
  ajouter: (s: Service[]) => void
}) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <>
      <div className="ajouts">
        <button type="button" className={classeBouton('secondaire', 'bas')} onClick={() => setOuvert(true)}>
          <Icone nom="plus" />
          Ajouter des services
        </button>
        {services.length === 0 && <span className="sous">Ton catalogue est vide. Crée d’abord un service.</span>}
      </div>
      {ouvert && (
        <Fenetre
          services={services}
          activites={activites}
          derniers={derniers}
          fermer={() => setOuvert(false)}
          valider={(l) => {
            ajouter(l)
            setOuvert(false)
          }}
        />
      )}
    </>
  )
}

function Fenetre({
  services,
  activites,
  derniers,
  fermer,
  valider,
}: {
  services: Service[]
  activites: Activite[]
  derniers: Record<string, DernierPrix>
  fermer: () => void
  valider: (s: Service[]) => void
}) {
  const fenetre = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (fenetre.current && !fenetre.current.open) fenetre.current.showModal()
  }, [])
  const [mot, setMot] = useState('')
  const [onglet, setOnglet] = useState('')
  const [choisis, setChoisis] = useState<string[]>([])
  const filtre = mot.trim().toLowerCase()
  const visibles = services.filter(
    (s) => (!onglet || activiteDuCode(s.code) === onglet) && (!filtre || [s.nom, s.code, s.description].some((t) => t.toLowerCase().includes(filtre))),
  )
  const groupes = [
    ...activites.map((a) => ({ code: a.code, nom: a.nom, liste: visibles.filter((s) => activiteDuCode(s.code) === a.code) })),
    { code: '', nom: 'Sans activité', liste: visibles.filter((s) => !activites.some((a) => a.code === activiteDuCode(s.code))) },
  ].filter((g) => g.liste.length)
  const selection = services.filter((s) => choisis.includes(s.id))
  const basculer = (id: string) => setChoisis((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))

  return (
    <dialog
      ref={fenetre}
      className="confirmation choix-services"
      aria-labelledby="choix-titre"
      onCancel={(e) => {
        e.preventDefault()
        fermer()
      }}
      onClick={(e) => e.target === e.currentTarget && fermer()}
    >
      <div className="verre dialogue">
        <h1 id="choix-titre">Ajouter des services au devis</h1>
        <div className="recherche controle">
          <Icone nom="recherche" />
          <input
            type="search"
            aria-label="Chercher un service ou un code"
            placeholder="Chercher un service ou un code, par exemple « tournage » ou « 020301 »"
            value={mot}
            onChange={(e) => setMot(e.target.value)}
            autoFocus
          />
        </div>
        <div className="segment" role="radiogroup" aria-label="Activité">
          {[{ code: '', nom: 'Toutes' }, ...activites].map((a) => (
            <button key={a.code || 'toutes'} type="button" role="radio" aria-checked={onglet === a.code} className={onglet === a.code ? 'actif' : ''} onClick={() => setOnglet(a.code)}>
              {a.code || 'Toutes'}
            </button>
          ))}
        </div>
        {services.some((s) => derniers[s.id]) && (
          <div className="choix-entete petit">
            <span>Dernier prix de ce client</span>
          </div>
        )}
        <div className="choix-liste">
          {groupes.length === 0 && <p className="sous">Aucun service ne correspond.</p>}
          {groupes.map((g) => (
            <div key={g.code || 'sans'} className="pile" style={{ gap: 2 }}>
              <div className="ligne" style={{ gap: 10, alignItems: 'baseline', padding: '4px 2px' }}>
                {g.code && <span className="fort" style={{ color: 'var(--rouge-profond)' }}>{g.code}</span>}
                <span className="fort">{g.nom}</span>
              </div>
              {g.liste.map((s) => {
                const on = choisis.includes(s.id)
                return (
                  <label key={s.id} className={`choix-service${on ? ' choisi' : ''}`}>
                    <input type="checkbox" checked={on} onChange={() => basculer(s.id)} />
                    <span className="sous" style={{ width: 96, fontVariantNumeric: 'tabular-nums' }}>
                      {s.code || '—'}
                    </span>
                    <span className="fort" style={{ flex: 1 }}>
                      {s.nom}
                    </span>
                    {derniers[s.id] && (
                      <span className="choix-prix">
                        <span className="sous">
                          {derniers[s.id].numero} · {dateFr(derniers[s.id].date)}
                        </span>
                        <span className="fort">{da(derniers[s.id].prix)}</span>
                      </span>
                    )}
                  </label>
                )
              })}
            </div>
          ))}
        </div>
        <div className="ligne entre" style={{ borderTop: '1px solid var(--filet)', paddingTop: 12, gap: 12, flexWrap: 'wrap' }}>
          <span className="deux-lignes">
            <span className="fort">
              {selection.length} service{selection.length > 1 ? 's' : ''} choisi{selection.length > 1 ? 's' : ''}
            </span>
            <span className="petit">Tu changes le prix, la quantité et la description dans le devis.</span>
          </span>
          <span className="ligne" style={{ gap: 10 }}>
            <button type="button" className={classeBouton()} onClick={fermer}>
              Annuler
            </button>
            <button type="button" className={classeBouton('principal')} disabled={!selection.length} onClick={() => valider(selection)}>
              Ajouter au devis
            </button>
          </span>
        </div>
      </div>
    </dialog>
  )
}
