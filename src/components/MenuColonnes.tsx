'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { appliquerColonnes, choisirPrereglage, enregistrerIndicateur, enregistrerPrereglage, remettreLargeurs } from '@/app/(app)/media-buying/actions'
import { CATALOGUE_META, FAMILLES, SIGNES, calculer, cleIndicateur, direFormule, direIndicateur, formuleComplete, nomColonne, type Catalogue, type FormatIndicateur, type Indicateur, type Jeton, type MonPrereglage } from '@/lib/colonnes'
import { CATALOGUE_TIKTOK } from '@/lib/colonnes-tiktok'
import { nombre } from '@/lib/format'
import { Coche, ColonnesChoisies, Fenetre, sansAccent } from './colonnes-commun'

// Media buying, « Colonnes » (ligne 2, maquettes validées le 15/12/2026) : la pilule et son menu de préréglages,
// la fenêtre « Personnaliser les colonnes » (cocher, ranger, enregistrer un préréglage) et « Créer un indicateur » (une formule).
// « plateforme » : Meta, ou l'onglet TikTok (lot E, maquette validée le 25/12/2026), avec ses colonnes et ses réglages à lui.
type Plateforme = 'meta' | 'tiktok'
const catalogue = (p: Plateforme): Catalogue => (p === 'tiktok' ? CATALOGUE_TIKTOK : CATALOGUE_META)
// L'exemple de formule, et ce que la fenêtre « Créer un indicateur » propose d'écrire.
const EXEMPLES: Record<Plateforme, { formule: string; nom: string; description: string }> = {
  meta: { formule: 'Couverture ÷ Appels', nom: 'Couverture par appel', description: 'Combien de personnes touchées pour obtenir un appel.' },
  tiktok: { formule: 'Couverture ÷ Abonnés gagnés', nom: 'Couverture par abonné', description: 'Combien de personnes touchées pour gagner un abonné.' },
}

// Les nombres d'une ligne du tableau, pour montrer ce que donne une formule avant de l'enregistrer.
export type ApercuLigne = { nom: string; valeurs: Record<string, number | null> }

export function MenuColonnes({ actuel, miens, indicateurs, premiere, apercu, plateforme = 'meta', largeursReglees = false }: { actuel: { prereglage: string; nom: string; cles: string[] }; miens: MonPrereglage[]; indicateurs: Indicateur[]; premiere: string; apercu: ApercuLigne | null; plateforme?: Plateforme; largeursReglees?: boolean }) {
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
      const r = await choisirPrereglage(cle, plateforme)
      if ('ok' in r) router.refresh()
    })
  }
  const choix = (cle: string, nom: string) => (
    <button key={cle} type="button" role="menuitemradio" aria-checked={actuel.prereglage === cle} className={`fm-choix${actuel.prereglage === cle ? ' on' : ''}`} onClick={() => choisir(cle)}>
      {nom}
    </button>
  )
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
          {catalogue(plateforme).prereglages.map((p) => choix(p.cle, p.nom))}
          {miens.length > 0 && <span className="petit fm-groupe">Mes préréglages</span>}
          {miens.map((p) => choix(`p:${p.id}`, p.nom))}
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
            {/* La largeur des colonnes (26/12/2026) : dès qu'une a été glissée, chacune peut reprendre celle de départ. */}
            {largeursReglees && (
              <button
                type="button"
                className="btn controle"
                onClick={() => {
                  setOuvert(false)
                  demarrer(async () => {
                    const r = await remettreLargeurs(plateforme)
                    if ('ok' in r) router.refresh()
                  })
                }}
              >
                Remettre les largeurs d’origine
              </button>
            )}
            <p className="petit fm-note">Le préréglage choisi reste en place sur les trois onglets, et à ta prochaine visite.</p>
          </div>
        </div>
      )}
      {perso && <Personnaliser depart={actuel.cles} indicateurs={indicateurs} premiere={premiere} apercu={apercu} plateforme={plateforme} fermer={() => setPerso(false)} />}
    </div>
  )
}

// ---------- Personnaliser les colonnes ----------

function Personnaliser({ depart, indicateurs, premiere, apercu, plateforme, fermer }: { depart: string[]; indicateurs: Indicateur[]; premiere: string; apercu: ApercuLigne | null; plateforme: Plateforme; fermer: () => void }) {
  const router = useRouter()
  const cat = catalogue(plateforme)
  const [choisies, setChoisies] = useState(depart)
  const [miens, setMiens] = useState(indicateurs)
  const [cherche, setCherche] = useState('')
  const [nom, setNom] = useState('')
  const [probleme, setProbleme] = useState('')
  const [creer, setCreer] = useState(false)
  const [enCours, demarrer] = useTransition()

  const basculer = (cle: string) => setChoisies((l) => (l.includes(cle) ? l.filter((x) => x !== cle) : [...l, cle]))
  const voir = (n: string) => !cherche.trim() || sansAccent(n).includes(sansAccent(cherche.trim()))
  const finir = (faire: () => Promise<{ ok: true } | { probleme: string }>) =>
    demarrer(async () => {
      setProbleme('')
      const r = await faire().catch(() => ({ probleme: 'Rubis n’a pas pu enregistrer. Réessaie.' }))
      if ('probleme' in r) return setProbleme(r.probleme)
      router.refresh()
      fermer()
    })

  if (creer)
    return (
      <CreerIndicateur
        apercu={apercu}
        plateforme={plateforme}
        fermer={() => setCreer(false)}
        cree={(i) => {
          setMiens((l) => [...l.filter((x) => x.id !== i.id), i])
          setChoisies((l) => (l.includes(cleIndicateur(i.id)) ? l : [...l, cleIndicateur(i.id)]))
          setCreer(false)
          router.refresh()
        }}
      />
    )
  return (
    <Fenetre titre="Personnaliser les colonnes" fermer={fermer} classe="colonnes-fenetre">
      <div className="deux-lignes">
        <h1>Personnaliser les colonnes</h1>
        <p className="sous">Coche ce que tu veux voir, puis range les colonnes dans l’ordre du tableau.</p>
      </div>
      <div className="colonnes-corps">
        <div className="colonnes-familles">
          <input type="search" className="saisie" value={cherche} onChange={(e) => setCherche(e.target.value)} placeholder="Chercher un indicateur" aria-label="Chercher un indicateur" />
          {FAMILLES.map(([famille, titre]) => {
            const items = cat.colonnes.filter((c) => c.famille === famille && voir(c.nom))
            if (items.length === 0) return null
            return (
              <div key={famille} className="colonnes-famille">
                <span className="colonnes-titre">{titre}</span>
                <div className="colonnes-grille">
                  {items.map((c) => (
                    <Coche key={c.cle} on={choisies.includes(c.cle)} onClick={() => basculer(c.cle)}>
                      <span>{c.nom}</span>
                    </Coche>
                  ))}
                </div>
              </div>
            )
          })}
          <div className="colonnes-famille">
            <div className="ligne" style={{ justifyContent: 'space-between', gap: 10 }}>
              <span className="colonnes-titre">Mes indicateurs</span>
              <button type="button" className="btn controle colonnes-creer" onClick={() => setCreer(true)}>
                + Créer un indicateur
              </button>
            </div>
            {miens
              .filter((i) => voir(i.nom))
              .map((i) => (
                <Coche key={i.id} on={choisies.includes(cleIndicateur(i.id))} onClick={() => basculer(cleIndicateur(i.id))}>
                  <span>{i.nom}</span>
                  <span className="petit">{direFormule(i.formule, cat)}</span>
                </Coche>
              ))}
            {miens.length === 0 && <span className="petit">Une formule entre des indicateurs, par exemple « {EXEMPLES[plateforme].formule} ».</span>}
          </div>
        </div>
        <ColonnesChoisies choisies={choisies} changer={setChoisies} nom={(cle) => nomColonne(cle, miens, cat)} premiere={premiere} glisser="Glisse une ligne pour changer l’ordre." />
      </div>
      {probleme && (
        <p className="sous" role="alert" style={{ color: 'var(--sombre)' }}>
          {probleme}
        </p>
      )}
      <div className="colonnes-bas">
        <div className="ligne" style={{ gap: 10, flexWrap: 'wrap' }}>
          <input type="text" className="saisie colonnes-nom" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={60} placeholder="Nom du préréglage" aria-label="Nom du préréglage" />
          <button type="button" className="btn controle" disabled={enCours} onClick={() => finir(() => enregistrerPrereglage(nom, choisies, plateforme))}>
            Enregistrer comme préréglage
          </button>
        </div>
        <div className="ligne" style={{ gap: 10 }}>
          <button type="button" className="btn controle" onClick={fermer}>
            Annuler
          </button>
          <button type="button" className="btn principal" disabled={enCours} onClick={() => finir(() => appliquerColonnes(choisies, plateforme))}>
            Appliquer
          </button>
        </div>
      </div>
    </Fenetre>
  )
}

// ---------- Créer un indicateur ----------

// Ce que vaut un indicateur, dit dans l'aperçu : « 454 185 de couverture ÷ 451 appels ».
const UNITES: Record<string, string> = {
  depense: '$ dépensés',
  impressions: 'impressions',
  couverture: 'de couverture',
  resultats: 'résultats',
  clics: 'clics',
  clics_lien: 'clics sur le lien',
  lectures: 'lectures de la vidéo',
  vues_3s: 'vues de 3 secondes',
  thruplays: 'ThruPlays',
  p25: 'vues à 25 %',
  p50: 'vues à 50 %',
  p75: 'vues à 75 %',
  p95: 'vues à 95 %',
  p100: 'vues à 100 %',
  reactions: 'réactions',
  commentaires: 'commentaires',
  partages: 'partages',
  enregistrements: 'enregistrements',
  conversations: 'conversations',
  appels: 'appels',
  appels_20s: 'appels de 20 s',
  appels_60s: 'appels d’une minute',
  interactions_publication: 'interactions avec la publication',
  jaime_page: 'J’aime la Page',
  nouveaux_contacts: 'nouveaux contacts de messagerie',
  vues_destination: 'vues de page de destination',
  prospects: 'prospects',
  achats: 'achats',
  inscriptions: 'inscriptions terminées',
  // Ceux de TikTok (lot E).
  conversions: 'conversions',
  vues_2s: 'vues de 2 secondes',
  vues_6s: 'vues de 6 secondes',
  jaime: 'J’aime',
  abonnes: 'abonnés gagnés',
  visites_profil: 'visites du profil',
}
const FORMATS: [FormatIndicateur, string][] = [
  ['nombre', 'Nombre'],
  ['pourcentage', 'Pourcentage'],
  ['dollars', 'Dollars'],
]

function CreerIndicateur({ apercu, plateforme, fermer, cree }: { apercu: ApercuLigne | null; plateforme: Plateforme; fermer: () => void; cree: (i: Indicateur) => void }) {
  const mesures = catalogue(plateforme).mesures
  const [nom, setNom] = useState('')
  const [formule, setFormule] = useState<Jeton[]>([])
  const [format, setFormat] = useState<FormatIndicateur>('nombre')
  const [description, setDescription] = useState('')
  const [liste, setListe] = useState(false)
  const [probleme, setProbleme] = useState('')
  const [enCours, demarrer] = useTransition()
  const ajouter = (j: Jeton) => setFormule((f) => (f.length < 40 ? [...f, j] : f))
  const complete = formule.length > 0 && formuleComplete(formule)
  const resultat = apercu && complete ? calculer(formule, (m) => apercu.valeurs[m] ?? null) : null
  const enregistrer = () =>
    demarrer(async () => {
      setProbleme('')
      const r = await enregistrerIndicateur({ nom, formule, format, description }, plateforme).catch(() => ({ probleme: 'Rubis n’a pas pu enregistrer. Réessaie.' }))
      if ('probleme' in r) return setProbleme(r.probleme)
      cree(r.indicateur)
    })
  return (
    <Fenetre titre="Créer un indicateur" fermer={fermer} classe="indicateur-fenetre">
      <div className="deux-lignes">
        <h1>Créer un indicateur</h1>
        <p className="sous">Une formule entre des indicateurs. Il devient une colonne, sur les trois onglets.</p>
      </div>
      <div className="champ" style={{ flex: 'none' }}>
        <label htmlFor="indicateur-nom">Nom</label>
        <input id="indicateur-nom" type="text" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={60} placeholder={EXEMPLES[plateforme].nom} />
      </div>
      <div className="indicateur-bloc">
        <span className="etiquette">Formule</span>
        <div
          className="indicateur-formule"
          tabIndex={0}
          aria-label="Formule : Retour arrière efface le dernier élément"
          onKeyDown={(e) => {
            if (e.key === 'Backspace') setFormule((f) => f.slice(0, -1))
          }}
        >
          {formule.length === 0 && <span className="petit">Ajoute un indicateur, un signe, puis un autre indicateur.</span>}
          {formule.map((j, k) =>
            j.t === 'm' ? (
              <button key={k} type="button" className="indicateur-jeton" title="Retirer" onClick={() => setFormule((f) => f.filter((_, x) => x !== k))}>
                {mesures.find(([c]) => c === j.c)?.[1] ?? j.c}
              </button>
            ) : (
              <button key={k} type="button" className="indicateur-signe-pose" title="Retirer" onClick={() => setFormule((f) => f.filter((_, x) => x !== k))}>
                {SIGNES[j.c]}
              </button>
            ),
          )}
        </div>
        <div className="ligne" style={{ gap: 8, flexWrap: 'wrap', position: 'relative' }}>
          <button type="button" className="fm-pastille" aria-expanded={liste} onClick={() => setListe((o) => !o)}>
            <b>Ajouter un indicateur</b>
            <span aria-hidden="true" className="fm-chevron">
              ▾
            </span>
          </button>
          {liste && (
            <div className="fm-liste verre indicateur-liste" role="menu">
              {mesures.map(([c, n]) => (
                <button
                  key={c}
                  type="button"
                  role="menuitem"
                  className="fm-choix"
                  onClick={() => {
                    ajouter({ t: 'm', c })
                    setListe(false)
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
          {(['+', '-', '*', '/', '(', ')'] as const).map((s) => (
            <button key={s} type="button" className="indicateur-signe" aria-label={`Ajouter ${SIGNES[s]}`} onClick={() => ajouter({ t: 'o', c: s })}>
              {SIGNES[s]}
            </button>
          ))}
        </div>
      </div>
      <div className="indicateur-bloc">
        <span className="etiquette">Format</span>
        <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
          {FORMATS.map(([f, n]) => (
            <button key={f} type="button" className={`indicateur-format${format === f ? ' on' : ''}`} aria-pressed={format === f} onClick={() => setFormat(f)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="champ" style={{ flex: 'none' }}>
        <label htmlFor="indicateur-description">Description (facultatif)</label>
        <input id="indicateur-description" type="text" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} placeholder={EXEMPLES[plateforme].description} />
      </div>
      {apercu && (
        <div className="indicateur-apercu">
          <div className="deux-lignes" style={{ minWidth: 0 }}>
            <span className="petit">Aperçu sur {apercu.nom}</span>
            <span style={{ fontSize: 14 }}>
              {formule.length === 0
                ? 'La formule se calcule ici, sur la première ligne du tableau.'
                : formule
                    .map((j) => {
                      if (j.t === 'o') return SIGNES[j.c]
                      const v = apercu.valeurs[j.c]
                      return v === null || v === undefined ? `${UNITES[j.c] ?? j.c} : pas de chiffre` : `${j.c === 'depense' ? direIndicateur(v, 'dollars').replace(/\s?\$$/, '') : nombre(v)} ${UNITES[j.c] ?? j.c}`
                    })
                    .join(' ')}
            </span>
          </div>
          <b className="indicateur-resultat">{resultat === null ? '—' : direIndicateur(resultat, format)}</b>
        </div>
      )}
      {probleme && (
        <p className="sous" role="alert" style={{ color: 'var(--sombre)' }}>
          {probleme}
        </p>
      )}
      <div className="ligne actions" style={{ gap: 10 }}>
        <button type="button" className="btn controle" onClick={fermer}>
          Annuler
        </button>
        <button type="button" className="btn principal" disabled={enCours || !complete || !nom.trim()} onClick={enregistrer}>
          Enregistrer l’indicateur
        </button>
      </div>
    </Fenetre>
  )
}
