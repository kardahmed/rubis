'use client'

import { useState, useTransition } from 'react'
import { enregistrerCiblage } from '@/app/(app)/mes-informations/meta/audiences/actions'
import type { AudienceDuClient, CiblageDuClient } from '@/lib/donnees-audiences'
import { GENRES, INTERETS, LANGUES, MESSAGERIES, PAR_DEFAUT, PLACEMENTS_META, compatible, placementsEnRetrait, placementsLibres, plateformeDe, type AudienceMeta, type PlacementsMeta } from '@/lib/meta'
import { ChoixAudiences } from './ChoixAudiences'
import { ChoixMultiple } from './ChoixMultiple'
import { ChoixZones } from './ChoixZones'
import { Etiquettes } from './Etiquettes'
import { classeBouton } from './ui'

// L'audience et les placements d'un ad set Meta, comme dans le Gestionnaire de publicités.
// Le formulaire reçoit les champs habituels (advantage, lieux, age_min, langues…), précédés de `prefixe` quand
// plusieurs ad sets sont dans le même formulaire. `onChange` reçoit l'audience et les placements à chaque changement.
export function ReglagesMeta({
  prefixe = '',
  lieu,
  objectif = '',
  audience,
  placements,
  onChange,
  audiencesDispo,
  lienCreer,
  ciblages,
  clientCiblage,
}: {
  prefixe?: string
  // L'objectif de la campagne : Meta n'accepte des placements manuels que pour Notoriété et Trafic.
  objectif?: string
  // Le lieu de conversion de la campagne : il décide des placements compatibles.
  lieu: string
  audience: AudienceMeta
  placements: PlacementsMeta
  onChange?: (audience: AudienceMeta, placements: PlacementsMeta) => void
  // Les audiences rattachées au client : elles se choisissent dans une liste. Sans elles, on écrit leur nom.
  audiencesDispo?: AudienceDuClient[]
  // « Créer une audience », pour moi seulement.
  lienCreer?: string
  // Les ciblages enregistrés du client, à reprendre ; et le client pour « Enregistrer ce ciblage » (moi seulement).
  ciblages?: CiblageDuClient[]
  clientCiblage?: string
}) {
  const [a, setA] = useState(audience)
  // Un ciblage repris remplace tous les réglages : les champs se redessinent avec lui.
  const [version, setVersion] = useState(0)
  const [nomCiblage, setNomCiblage] = useState('')
  const [enregistre, setEnregistre] = useState<{ ok?: string; erreur?: string } | null>(null)
  const [enCours, demarrer] = useTransition()
  const libres = !objectif || placementsLibres(objectif)
  const [manuelsChoisis, setManuels] = useState(placements.mode === 'manuels')
  const manuels = libres && manuelsChoisis
  const [coches, setCoches] = useState<string[]>(placements.mode === 'manuels' ? placements.choisis : PAR_DEFAUT.filter((x) => compatible(lieu, x)))
  const ages = Array.from({ length: 48 }, (_, i) => i + 18)
  const n = (nom: string) => `${prefixe}${nom}`

  const changer = (suite: AudienceMeta, m = manuels, c = coches) => {
    setA(suite)
    onChange?.(suite, { mode: m ? 'manuels' : 'advantage', choisis: m ? c.filter((x) => compatible(lieu, x)) : [] })
  }
  const maj = <K extends keyof AudienceMeta>(cle: K, valeur: AudienceMeta[K]) => changer({ ...a, [cle]: valeur })

  const reprendre = (id: string) => {
    const g = ciblages?.find((x) => x.id === id)
    if (!g) return
    changer({ ...g.audience })
    setVersion((v) => v + 1)
  }
  return (
    <>
      <h2 className="titre-section">Audience</h2>
      {(ciblages?.length || clientCiblage !== undefined) && (
        <div className="ciblage-actions">
          {ciblages && ciblages.length > 0 && (
            <div className="champ">
              <label htmlFor={n('reprendre')}>Reprendre un ciblage</label>
              <select id={n('reprendre')} className="choix" value="" onChange={(e) => reprendre(e.target.value)}>
                <option value="">Choisir un ciblage enregistré</option>
                {ciblages.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nom}
                  </option>
                ))}
              </select>
            </div>
          )}
          {clientCiblage !== undefined && (
            <>
              <div className="champ">
                <label htmlFor={n('nom_ciblage')}>Enregistrer ce ciblage sous le nom</label>
                <input id={n('nom_ciblage')} className="saisie" maxLength={120} placeholder="Femmes Alger 25 à 45 ans" value={nomCiblage} onChange={(e) => setNomCiblage(e.target.value)} />
              </div>
              <button
                type="button"
                className={classeBouton()}
                disabled={enCours || !nomCiblage.trim()}
                onClick={() =>
                  demarrer(async () => {
                    const r = await enregistrerCiblage(clientCiblage, nomCiblage, a)
                    setEnregistre(r)
                    if (r.ok) setNomCiblage('')
                  })
                }
              >
                Enregistrer ce ciblage
              </button>
            </>
          )}
          {enregistre && <span className="sous" style={enregistre.ok ? undefined : { color: 'var(--sombre)' }}>{enregistre.ok ?? enregistre.erreur}</span>}
        </div>
      )}
      <div key={version} className="pile" style={{ gap: 'inherit' }}>
      <label className="interrupteur">
        <span>
          <span className="fort">Audience Advantage+</span>
          <span className="sous" style={{ display: 'block', fontSize: 14 }}>
            {a.advantage ? 'Meta trouve l’audience. Tes réglages ci-dessous servent de suggestions.' : 'Désactivée : tes réglages d’âge, de genre et d’intérêts deviennent stricts.'}
          </span>
        </span>
        <input type="checkbox" name={n('advantage')} checked={a.advantage} onChange={(e) => maj('advantage', e.target.checked)} />
      </label>
      <div className="groupe-reglages">
        <div>
          <h3>Contrôles d’audience</h3>
          <p className="sous">Meta ne sort jamais de ces réglages, même avec Advantage+.</p>
        </div>
        <ChoixZones id={n('lieux')} label="Lieux" defaultValue={a.lieux} onChange={(z) => maj('lieux', z)} />
        <div className="grille-2">
          <div className="champ">
            <label htmlFor={n('age_min')}>Âge minimum</label>
            <select id={n('age_min')} name={n('age_min')} className="choix" value={String(a.age_min)} onChange={(e) => maj('age_min', Number(e.target.value))}>
              {[18, 19, 20, 21, 22, 23, 24, 25].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          <ChoixMultiple id={n('langues')} name={n('langues')} label="Langues" options={LANGUES} defaut={a.langues} vide="Toutes les langues" onChange={(l) => maj('langues', l)} />
        </div>
        {audiencesDispo ? (
          <ChoixAudiences name={n('exclues')} label="Audiences personnalisées à exclure" defaut={a.exclues} options={audiencesDispo} exclu lienCreer={lienCreer} onChange={(l) => maj('exclues', l)} />
        ) : (
          <Etiquettes name={n('exclues')} label="Audiences personnalisées à exclure" defaut={a.exclues} placeholder="Nom de l’audience dans Meta" exclu onChange={(l) => maj('exclues', l)} />
        )}
      </div>
      <div className="groupe-reglages">
        <div>
          <h3>{a.advantage ? 'Suggestions d’audience' : 'Audience'}</h3>
          <p className="sous">{a.advantage ? 'Meta les essaie en premier, puis peut aller plus large.' : 'Meta reste dans ces réglages.'}</p>
        </div>
        <div className="grille-3">
          <div className="champ">
            <label htmlFor={n('age_de')}>Âge de</label>
            <select id={n('age_de')} name={n('age_de')} className="choix" value={String(a.age_de)} onChange={(e) => maj('age_de', Number(e.target.value))}>
              {ages.map((x) => (
                <option key={x} value={x}>
                  {x === 65 ? '65+' : x}
                </option>
              ))}
            </select>
          </div>
          <div className="champ">
            <label htmlFor={n('age_a')}>à</label>
            <select id={n('age_a')} name={n('age_a')} className="choix" value={String(a.age_a)} onChange={(e) => maj('age_a', Number(e.target.value))}>
              {ages.map((x) => (
                <option key={x} value={x}>
                  {x === 65 ? '65+' : x}
                </option>
              ))}
            </select>
          </div>
          <div className="champ">
            <label htmlFor={n('genre')}>Genre</label>
            <select id={n('genre')} name={n('genre')} className="choix" value={a.genre} onChange={(e) => maj('genre', e.target.value as AudienceMeta['genre'])}>
              {GENRES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Etiquettes name={n('interets')} label="Ciblage avancé : intérêts, comportements, données démographiques" defaut={a.interets} suggestions={INTERETS} placeholder="Ajouter un intérêt ou un comportement" onChange={(l) => maj('interets', l)} />
        {audiencesDispo ? (
          <ChoixAudiences name={n('audiences')} label="Audiences personnalisées et similaires" defaut={a.audiences} options={audiencesDispo} lienCreer={lienCreer} onChange={(l) => maj('audiences', l)} />
        ) : (
          <Etiquettes name={n('audiences')} label="Audiences personnalisées et similaires" defaut={a.audiences} placeholder="Nom de l’audience dans Meta" onChange={(l) => maj('audiences', l)} />
        )}
      </div>
      </div>
      <h2 className="titre-section">Placements</h2>
      <div className="segment controle">
        <label>
          <input type="radio" name={n('placements_mode')} value="advantage" checked={!manuels} onChange={() => {
            setManuels(false)
            changer(a, false)
          }} />
          Placements Advantage+
        </label>
        <label>
          <input type="radio" name={n('placements_mode')} value="manuels" checked={manuels} disabled={!libres} onChange={() => {
            setManuels(true)
            changer(a, true)
          }} />
          Placements manuels
        </label>
      </div>
      {manuels && objectif && placementsEnRetrait(objectif) && (
        <p className="note-placements">
          Pour l’objectif {objectif.split(' · ')[0]}, Meta retire peu à peu ce choix, compte par compte. Si ton compte ne l’a plus, Meta refusera l’ad set à l’envoi et Rubis te montrera sa réponse.
        </p>
      )}
      {libres && <fieldset className="groupe-reglages" disabled={!manuels} style={manuels ? undefined : { opacity: 0.55 }}>
        <div>
          <h3>Placements manuels</h3>
          <p className="sous">Seulement si tu choisis « Placements manuels ».</p>
        </div>
        {PLACEMENTS_META.map(([g, liste]) => (
          <div key={g}>
            <p className="groupe-cases">{g}</p>
            <div className="cases">
              {liste.map((x) => {
                // Un emplacement suit sa plateforme : plateforme décochée, emplacement grisé (comme chez Meta).
                const plateforme = plateformeDe(x)
                const ok = compatible(lieu, x) && (!plateforme || (compatible(lieu, plateforme) && coches.includes(plateforme)))
                return (
                  <label key={x} className="case" style={ok ? undefined : { opacity: 0.45 }}>
                    <input
                      type="checkbox"
                      name={n('placement')}
                      value={x}
                      disabled={!ok}
                      checked={ok && coches.includes(x)}
                      onChange={(e) => {
                        const suite = e.target.checked ? [...coches, x] : coches.filter((y) => y !== x)
                        setCoches(suite)
                        changer(a, manuels, suite)
                      }}
                    />
                    {x}
                  </label>
                )
              })}
            </div>
          </div>
        ))}
      </fieldset>}
      {libres && MESSAGERIES.includes(lieu) && <p className="note-placements">Les choix suivent le lieu de conversion : pour {lieu}, Rubis ne propose que les placements compatibles.</p>}
    </>
  )
}
