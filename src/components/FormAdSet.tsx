'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerAdSet, supprimerDuPlan } from '@/app/(app)/ads/actions'
import { nomAdSet, objectifCalcule, trouverObjectif } from '@/lib/ads'
import { lireCentimes, nombre, saisieCentimes } from '@/lib/format'
import { GENRES, INTERETS, LANGUES, lireAudience, lirePlacements, placementsPour } from '@/lib/meta'
import type { AdSet, Campagne } from '@/lib/types'
import { ChoixZones } from './ChoixZones'
import { Etiquettes } from './Etiquettes'
import { ANeuf } from './ANeuf'
import { Champ, Icone, Message, classeBouton } from './ui'

type Props = { campagne: Campagne; adset?: AdSet; retour: string }

function Formulaire({ campagne, adset, retour }: Props) {
  const [etat, action, enCours] = useActionState(enregistrerAdSet, {})
  const [montant, setMontant] = useState(adset?.budget_usd ? saisieCentimes(adset.budget_usd) : '')
  const abo = campagne.mode === 'abo'
  const o = trouverObjectif(campagne.objectif)
  const ordre = adset?.ordre ?? Math.max(0, ...campagne.adsets.map((a) => a.ordre)) + 1
  const prevu = abo ? objectifCalcule(lireCentimes(montant), campagne.cout, campagne.cpm) : null
  // Meta : l'audience et les placements comme dans le Gestionnaire de publicités. Les autres plateformes gardent un ciblage écrit.
  const meta = campagne.plateforme === 'Meta'
  const a = lireAudience(adset?.audience, campagne.zone)
  const pl = lirePlacements(adset?.placements)
  const [advantage, setAdvantage] = useState(a.advantage)
  const [manuels, setManuels] = useState(pl.mode === 'manuels')
  const ages = Array.from({ length: 48 }, (_, i) => i + 18)
  return (
    <>
      <div>
        <h1>{adset ? 'Modifier l’ad set' : 'Ajouter un ad set'}</h1>
        <p className="sous" style={{ overflowWrap: 'anywhere' }}>
          {nomAdSet(campagne.nom, ordre)}
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="campagne_id" value={campagne.id} />
        {adset && <input type="hidden" name="id" value={adset.id} />}
        {meta ? (
          <>
            <h2>Audience</h2>
            <label className="interrupteur">
              <span>
                <span className="fort">Audience Advantage+</span>
                <span className="petit" style={{ display: 'block' }}>
                  {advantage ? 'Meta trouve l’audience. Tes suggestions sont des pistes.' : 'Désactivée : tes réglages d’âge, de genre et d’intérêts deviennent stricts.'}
                </span>
              </span>
              <input type="checkbox" name="advantage" checked={advantage} onChange={(e) => setAdvantage(e.target.checked)} />
            </label>
            <div className="groupe-reglages">
              <div>
                <h3>Contrôles</h3>
                <p className="petit">Meta ne sort jamais de ces réglages, même avec Advantage+.</p>
              </div>
              <ChoixZones id="lieux" label="Lieux" defaultValue={etat.valeurs?.lieux ?? a.lieux} />
              <div className="champ">
                <label htmlFor="age_min">Âge minimum</label>
                <select id="age_min" name="age_min" className="choix" defaultValue={String(a.age_min)}>
                  {[18, 19, 20, 21, 22, 23, 24, 25].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </div>
              <Etiquettes name="langues" label="Langues (vide : toutes les langues)" defaut={a.langues} suggestions={LANGUES} placeholder="Ajouter une langue" />
              <Etiquettes name="exclues" label="Audiences personnalisées à exclure" defaut={a.exclues} placeholder="Nom de l’audience dans Meta" exclu />
            </div>
            <div className="groupe-reglages">
              <div>
                <h3>{advantage ? 'Suggestions d’audience' : 'Audience'}</h3>
                <p className="petit">{advantage ? 'Meta les essaie en premier, puis peut aller plus large.' : 'Meta reste dans ces réglages.'}</p>
              </div>
              <div className="rangee">
                <div className="champ">
                  <label htmlFor="age_de">Âge de</label>
                  <select id="age_de" name="age_de" className="choix" defaultValue={String(a.age_de)}>
                    {ages.map((x) => (
                      <option key={x} value={x}>
                        {x === 65 ? '65+' : x}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="champ">
                  <label htmlFor="age_a">à</label>
                  <select id="age_a" name="age_a" className="choix" defaultValue={String(a.age_a)}>
                    {ages.map((x) => (
                      <option key={x} value={x}>
                        {x === 65 ? '65+' : x}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="champ">
                  <label htmlFor="genre">Genre</label>
                  <select id="genre" name="genre" className="choix" defaultValue={a.genre}>
                    {GENRES.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <Etiquettes name="interets" label="Ciblage avancé : intérêts, comportements, données démographiques" defaut={a.interets} suggestions={INTERETS} placeholder="Ajouter un intérêt ou un comportement" />
              <Etiquettes name="audiences" label="Audiences personnalisées et similaires" defaut={a.audiences} placeholder="Nom de l’audience dans Meta" />
            </div>
            <h2>Placements</h2>
            <div className="segment controle">
              <label>
                <input type="radio" name="placements_mode" value="advantage" checked={!manuels} onChange={() => setManuels(false)} />
                Placements Advantage+
              </label>
              <label>
                <input type="radio" name="placements_mode" value="manuels" checked={manuels} onChange={() => setManuels(true)} />
                Placements manuels
              </label>
            </div>
            {manuels && (
              <div className="groupe-reglages">
                {placementsPour(campagne.lieu ?? '').map(([g, liste]) => (
                  <fieldset key={g} className="champ">
                    <legend>{g}</legend>
                    <div className="coches">
                      {liste.map((x) => (
                        <label key={x}>
                          <input type="checkbox" name="placement" value={x} defaultChecked={pl.mode === 'manuels' ? pl.choisis.includes(x) : true} />
                          {x}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            )}
            {['WhatsApp', 'Messenger', 'Instagram Direct'].includes(campagne.lieu ?? '') && (
              <p className="remarque">
                <Icone nom="info" taille={16} />
                <span>Campagne vers {campagne.lieu} : Rubis ne propose que les placements compatibles.</span>
              </p>
            )}
          </>
        ) : (
          <div className="rangee">
            <Champ id="ciblage" label="Ciblage" maxLength={200} placeholder="Familles, 28 à 45 ans" defaultValue={etat.valeurs?.ciblage ?? adset?.ciblage ?? ''} required />
          </div>
        )}
        {abo ? (
          <>
            <div className="rangee">
              <Champ id="budget_usd" montant label="Budget de l’ad set" taille="moyen" droite unite="$" inputMode="decimal" maxLength={12} value={montant} onChange={(e) => setMontant(e.target.value)} required />
            </div>
            <div className="encart">
              <span className="fort">Objectif calculé</span>
              <span className="montant">{prevu ? `${nombre(prevu)} ${o?.resultats ?? ''}` : '—'}</span>
            </div>
          </>
        ) : (
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>Campagne en CBO : le budget et l’objectif calculé sont sur la campagne.</span>
          </p>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            {adset ? 'Enregistrer l’ad set' : 'Ajouter l’ad set'}
          </button>
        </div>
      </form>
      {adset && campagne.etat === 'alancer' && (
        <form action={supprimerDuPlan}>
          <input type="hidden" name="campagne_id" value={campagne.id} />
          <input type="hidden" name="adset_id" value={adset.id} />
          <button type="submit" className="lien-action">
            <Icone nom="croix" taille={16} />
            Supprimer cet ad set et ses ads
          </button>
        </form>
      )}
    </>
  )
}

export function FormAdSet(props: Props) {
  if (props.adset) return <Formulaire {...props} />
  return (
    <ANeuf>
      <Formulaire {...props} />
    </ANeuf>
  )
}
