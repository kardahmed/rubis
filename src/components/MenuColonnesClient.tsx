'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { appliquerColonnesClient, choisirPrereglageClient, colonnesVueClient } from '@/app/(espace)/espace/actions'
import { FAMILLES_CLIENT, INDICATEURS_CLIENT, PREREGLAGES_CLIENT, nomIndicateurClient } from '@/lib/colonnes-client'
import { Coche, ColonnesChoisies, Fenetre, sansAccent } from './colonnes-commun'

// L'espace d'un client, « Colonnes » (maquettes validées le 17/12/2026) : la pilule, son menu de préréglages, et la fenêtre
// « Personnaliser les colonnes ». La même que dans mon Media buying, avec ce que je lui autorise : ni dollars, ni indicateur maison.
// « caches » : les indicateurs que j'ai décochés pour ce client. Ils n'apparaissent ni dans le tableau ni dans la fenêtre.
// « vue » : le client, dans la vue client de sa fiche. Le choix n'y vaut que pour moi (colonnesVueClient), rien ne s'envoie au client.

export function MenuColonnesClient({ actuel, caches, vue = '' }: { actuel: { prereglage: string; nom: string; cles: string[] }; caches: string[]; vue?: string }) {
  const router = useRouter()
  const [ouvert, setOuvert] = useState(false)
  const [perso, setPerso] = useState(false)
  const [enCours, demarrer] = useTransition()
  const boite = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ouvert) return
    const fermer = (e: MouseEvent) => boite.current && !boite.current.contains(e.target as Node) && setOuvert(false)
    const echap = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false)
    document.addEventListener('mousedown', fermer)
    document.addEventListener('keydown', echap)
    return () => {
      document.removeEventListener('mousedown', fermer)
      document.removeEventListener('keydown', echap)
    }
  }, [ouvert])
  const choisir = (cle: string) => {
    setOuvert(false)
    if (cle === actuel.prereglage) return
    demarrer(async () => {
      const r = await (vue ? colonnesVueClient(vue, cle, []) : choisirPrereglageClient(cle))
      if ('ok' in r) router.refresh()
    })
  }
  return (
    <div className="fm radio droite" ref={boite}>
      <button type="button" className="fm-pastille" aria-expanded={ouvert} aria-busy={enCours} onClick={() => setOuvert((o) => !o)}>
        <span>Colonnes</span>
        <b>{actuel.nom}</b>
        <span aria-hidden="true" className="fm-chevron">
          ▾
        </span>
      </button>
      {ouvert && (
        <div className="fm-liste verre" role="menu">
          <span className="petit fm-groupe">Préréglages</span>
          {PREREGLAGES_CLIENT.map((p) => (
            <button key={p.cle} type="button" role="menuitemradio" aria-checked={actuel.prereglage === p.cle} className={`fm-choix${actuel.prereglage === p.cle ? ' on' : ''}`} onClick={() => choisir(p.cle)}>
              {p.nom}
            </button>
          ))}
          <div className="fm-pied">
            <button
              type="button"
              className="btn controle"
              onClick={() => {
                setOuvert(false)
                setPerso(true)
              }}
            >
              Personnaliser les colonnes
            </button>
          </div>
        </div>
      )}
      {perso && <PersonnaliserClient depart={actuel.cles} caches={caches} vue={vue} fermer={() => setPerso(false)} />}
    </div>
  )
}

function PersonnaliserClient({ depart, caches, vue, fermer }: { depart: string[]; caches: string[]; vue: string; fermer: () => void }) {
  const router = useRouter()
  const [choisies, setChoisies] = useState(depart)
  const [cherche, setCherche] = useState('')
  const [probleme, setProbleme] = useState('')
  const [enCours, demarrer] = useTransition()
  const basculer = (cle: string) => setChoisies((l) => (l.includes(cle) ? l.filter((x) => x !== cle) : [...l, cle]))
  const voir = (n: string) => !cherche.trim() || sansAccent(n).includes(sansAccent(cherche.trim()))
  const appliquer = () =>
    demarrer(async () => {
      setProbleme('')
      const envoi = vue ? colonnesVueClient(vue, 'libre', choisies) : appliquerColonnesClient(choisies)
      const r = await envoi.catch(() => ({ probleme: 'Rubis n’a pas pu enregistrer. Réessayez.' }))
      if ('probleme' in r) return setProbleme(r.probleme)
      router.refresh()
      fermer()
    })
  return (
    <Fenetre titre="Personnaliser les colonnes" fermer={fermer} classe="colonnes-fenetre">
      <div className="deux-lignes">
        <h1>Personnaliser les colonnes</h1>
        <p className="sous">Cochez ce que vous voulez voir, puis rangez les colonnes dans l’ordre du tableau.</p>
      </div>
      <div className="colonnes-corps">
        <div className="colonnes-familles">
          <input type="search" className="saisie" value={cherche} onChange={(e) => setCherche(e.target.value)} placeholder="Chercher un indicateur" aria-label="Chercher un indicateur" />
          {FAMILLES_CLIENT.map(([famille, titre]) => {
            const items = INDICATEURS_CLIENT.filter((i) => i.famille === famille && !caches.includes(i.cle) && voir(i.nom))
            if (items.length === 0) return null
            return (
              <div key={famille} className="colonnes-famille">
                <span className="colonnes-titre">{titre}</span>
                <div className="colonnes-grille">
                  {items.map((i) => (
                    <Coche key={i.cle} on={choisies.includes(i.cle)} onClick={() => basculer(i.cle)}>
                      <span>{i.nom}</span>
                    </Coche>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        <ColonnesChoisies choisies={choisies} changer={setChoisies} nom={nomIndicateurClient} premiere="Campagne" glisser="Glissez une ligne pour changer l’ordre." />
      </div>
      {probleme && (
        <p className="sous" role="alert" style={{ color: 'var(--sombre)' }}>
          {probleme}
        </p>
      )}
      <div className="colonnes-bas" style={{ justifyContent: 'flex-end' }}>
        <div className="ligne" style={{ gap: 10 }}>
          <button type="button" className="btn controle" onClick={fermer}>
            Annuler
          </button>
          <button type="button" className="btn principal" disabled={enCours} onClick={appliquer}>
            Appliquer
          </button>
        </div>
      </div>
    </Fenetre>
  )
}
