'use client'

import { useState } from 'react'
import { GENRES, INTERETS, LANGUES, MESSAGERIES, PAR_DEFAUT, PLACEMENTS_META, compatible, type AudienceMeta, type PlacementsMeta } from '@/lib/meta'
import { ChoixMultiple } from './ChoixMultiple'
import { ChoixZones } from './ChoixZones'
import { Etiquettes } from './Etiquettes'

// L'audience et les placements d'un ad set Meta, comme dans le Gestionnaire de publicités.
// Le formulaire reçoit les champs habituels (advantage, lieux, age_min, langues…), précédés de `prefixe` quand
// plusieurs ad sets sont dans le même formulaire. `onChange` reçoit l'audience et les placements à chaque changement.
export function ReglagesMeta({
  prefixe = '',
  lieu,
  audience,
  placements,
  onChange,
}: {
  prefixe?: string
  // Le lieu de conversion de la campagne : il décide des placements compatibles.
  lieu: string
  audience: AudienceMeta
  placements: PlacementsMeta
  onChange?: (audience: AudienceMeta, placements: PlacementsMeta) => void
}) {
  const [a, setA] = useState(audience)
  const [manuels, setManuels] = useState(placements.mode === 'manuels')
  const [coches, setCoches] = useState<string[]>(placements.mode === 'manuels' ? placements.choisis : PAR_DEFAUT.filter((x) => compatible(lieu, x)))
  const ages = Array.from({ length: 48 }, (_, i) => i + 18)
  const n = (nom: string) => `${prefixe}${nom}`

  const changer = (suite: AudienceMeta, m = manuels, c = coches) => {
    setA(suite)
    onChange?.(suite, { mode: m ? 'manuels' : 'advantage', choisis: m ? c.filter((x) => compatible(lieu, x)) : [] })
  }
  const maj = <K extends keyof AudienceMeta>(cle: K, valeur: AudienceMeta[K]) => changer({ ...a, [cle]: valeur })

  return (
    <>
      <h2 className="titre-section">Audience</h2>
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
          <h3>Contrôles</h3>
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
        <Etiquettes name={n('exclues')} label="Audiences personnalisées à exclure" defaut={a.exclues} placeholder="Nom de l’audience dans Meta" exclu onChange={(l) => maj('exclues', l)} />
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
        <Etiquettes name={n('audiences')} label="Audiences personnalisées et similaires" defaut={a.audiences} placeholder="Nom de l’audience dans Meta" onChange={(l) => maj('audiences', l)} />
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
          <input type="radio" name={n('placements_mode')} value="manuels" checked={manuels} onChange={() => {
            setManuels(true)
            changer(a, true)
          }} />
          Placements manuels
        </label>
      </div>
      <fieldset className="groupe-reglages" disabled={!manuels} style={manuels ? undefined : { opacity: 0.55 }}>
        <div>
          <h3>Placements manuels</h3>
          <p className="sous">Seulement si tu choisis « Placements manuels ».</p>
        </div>
        {PLACEMENTS_META.map(([g, liste]) => (
          <div key={g}>
            <p className="groupe-cases">{g}</p>
            <div className="cases">
              {liste.map((x) => {
                const ok = compatible(lieu, x)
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
      </fieldset>
      {MESSAGERIES.includes(lieu) && <p className="note-placements">Les choix suivent le lieu de conversion : pour {lieu}, Rubis ne propose que les placements compatibles.</p>}
    </>
  )
}
