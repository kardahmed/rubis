'use client'

import Link from 'next/link'
import { useActionState, useRef, useState } from 'react'
import { demanderModification } from '@/app/(espace)/espace/actions'
import { CHANGEMENTS, type QuoiChangement } from '@/lib/demandes-plan'
import { da, lireMontant } from '@/lib/format'
import { ChoixZones } from './ChoixZones'
import { Televerser } from './Televerser'
import { Pastille } from './pastilles'
import { Champ, ChampLu, Icone, Message, classeBouton } from './ui'

// L'agence demande de changer le plan accepté d'un de ses clients (écrans 28 et 28 bis) : une ligne par changement.
// Les deux blocages de budget sont vérifiés avant l'envoi. Une pause ou un arrêt part avec un justificatif, obligatoire.

export type CampagneModifiable = { id: string; nom: string; etat: string; budget_da: number; consomme_da: number; zone: string; lien_url: string | null; drive_url: string | null }
type Ligne = { cle: number; campagne_id: string; quoi: QuoiChangement | 'ajout'; apres: string }

export function FormDemandeModification({ client, bc, campagnes }: { client: { id: string; nom: string }; bc: { id: string; nom: string; budget: number }; campagnes: CampagneModifiable[] }) {
  const [etat, action, enCours] = useActionState(demanderModification, {})
  const suivante = useRef(1)
  const [lignes, setLignes] = useState<Ligne[]>([{ cle: 0, campagne_id: campagnes[0]?.id ?? '', quoi: 'budget', apres: '' }])
  const [justificatif, setJustificatif] = useState('')
  const maj = (cle: number, f: (l: Ligne) => Ligne) => setLignes((ls) => ls.map((l) => (l.cle === cle ? f(l) : l)))
  const retour = `/espace/clients/${client.id}/plan/${bc.id}`

  // Ce que le plan deviendrait : le total des budgets, et aucun budget sous ce qui est consommé.
  const budgets = new Map(campagnes.map((c) => [c.id, c.budget_da]))
  for (const l of lignes) if (l.quoi === 'budget' && l.apres) budgets.set(l.campagne_id, lireMontant(l.apres))
  const total = [...budgets.values()].reduce((s, x) => s + x, 0)
  const sousConsomme = lignes.some((l) => l.quoi === 'budget' && l.apres && lireMontant(l.apres) < (campagnes.find((c) => c.id === l.campagne_id)?.consomme_da ?? 0))
  const avecJustificatif = lignes.some((l) => l.quoi === 'pause' || l.quoi === 'arret')
  const aEnvoyer = lignes.filter((l) => l.quoi !== 'ajout').map((l) => ({ campagne_id: l.campagne_id, quoi: l.quoi, apres: l.apres }))

  return (
    <>
      <div>
        <h1>Demander une modification</h1>
        <p className="sous">
          {client.nom}, plan média du {bc.nom}.
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="client_id" value={client.id} />
        <input type="hidden" name="budget_id" value={bc.id} />
        <input type="hidden" name="changements" value={JSON.stringify(aEnvoyer)} />
        {lignes.map((l, i) => {
          const c = campagnes.find((x) => x.id === l.campagne_id)
          const p = `l${l.cle}-`
          return (
            <div key={l.cle} className="pile" style={{ gap: 12 }}>
              {i > 0 && <hr style={{ width: '100%', border: 0, borderTop: '1px solid var(--filet)', margin: 0 }} />}
              <div className="rangee">
                <div className="champ">
                  <label htmlFor={`${p}campagne`}>Campagne</label>
                  <select id={`${p}campagne`} className="choix" value={l.campagne_id} disabled={l.quoi === 'ajout'} onChange={(e) => maj(l.cle, (x) => ({ ...x, campagne_id: e.target.value, apres: '' }))}>
                    {campagnes.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.nom}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="champ">
                  <label htmlFor={`${p}quoi`}>Ce que vous voulez changer</label>
                  <select id={`${p}quoi`} className="choix" value={l.quoi} onChange={(e) => maj(l.cle, (x) => ({ ...x, quoi: e.target.value as Ligne['quoi'], apres: '' }))}>
                    {CHANGEMENTS.map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {c && l.quoi === 'budget' && (
                <div className="rangee">
                  <ChampLu label="Valeur actuelle">{da(c.budget_da)}</ChampLu>
                  <Champ id={`${p}apres`} montant label="Nouvelle valeur" droite unite="DA" inputMode="numeric" required value={l.apres} onChange={(e) => {
                    const v = e.target.value
                    maj(l.cle, (x) => ({ ...x, apres: v }))
                  }} />
                </div>
              )}
              {c && l.quoi === 'zone' && (
                <>
                  <div className="rangee">
                    <ChampLu label="Valeur actuelle">{c.zone || '—'}</ChampLu>
                  </div>
                  <ChoixZones key={`${l.cle}-${l.campagne_id}`} id={`${p}zone`} label="Nouvelle zone" defaultValue="" onChange={(z) => maj(l.cle, (x) => ({ ...x, apres: z }))} />
                </>
              )}
              {c && l.quoi === 'creatif' && (
                <>
                  <div className="rangee">
                    <ChampLu label="Créatif actuel">{c.drive_url || '—'}</ChampLu>
                  </div>
                  <Televerser key={`${l.cle}-${l.campagne_id}`} id={`${p}apres`} valeur={l.apres} surChange={(u) => maj(l.cle, (x) => ({ ...x, apres: u }))} client={client.id} libelle={`${c.nom} - nouveau créatif`} label="Nouveau créatif" vous />
                </>
              )}
              {c && l.quoi === 'lien' && (
                <div className="rangee">
                  <ChampLu label="Valeur actuelle">{(l.quoi === 'lien' ? c.lien_url : c.drive_url) || '—'}</ChampLu>
                  <Champ id={`${p}apres`} label={l.quoi === 'lien' ? 'Nouveau lien de destination' : 'Nouveau lien du créatif dans Drive'} type="url" placeholder="https://" maxLength={490} required value={l.apres} onChange={(e) => {
                    const v = e.target.value.trim()
                    maj(l.cle, (x) => ({ ...x, apres: v }))
                  }} />
                </div>
              )}
              {l.quoi === 'ajout' && (
                <p className="remarque">
                  <Icone nom="info" taille={16} />
                  <span>
                    Pour une nouvelle campagne, envoyez une demande de campagne : elle arrive chez votre agence avec la plateforme, l’objectif et le budget.{' '}
                    <Link href={`/espace/clients/${client.id}/demande`} className="lien fort">
                      Demander une campagne
                    </Link>
                  </span>
                </p>
              )}
              {lignes.length > 1 && (
                <button type="button" className="lien-action" onClick={() => setLignes((ls) => ls.filter((x) => x.cle !== l.cle))}>
                  <Icone nom="croix" taille={16} />
                  Retirer ce changement
                </button>
              )}
            </div>
          )
        })}
        <div>
          <button type="button" className={classeBouton()} disabled={lignes.length >= 20} onClick={() => setLignes((ls) => [...ls, { cle: suivante.current++, campagne_id: campagnes[0]?.id ?? '', quoi: 'budget', apres: '' }])}>
            <Icone nom="plus" />
            Ajouter un changement
          </button>
        </div>
        {avecJustificatif && (
          <div className="rangee">
            <Champ id="justificatif" label="Justificatif, obligatoire" maxLength={600} required value={justificatif} onChange={(e) => setJustificatif(e.target.value)} />
          </div>
        )}
        <div className="controles-auto">
          <span>Vérifié avant l’envoi</span>
          <div className="ligne" style={{ flexWrap: 'wrap', gap: 8 }}>
            {total <= bc.budget ? (
              <Pastille genre="ok" icone="coche">
                Total après : {da(total)} sur {da(bc.budget)}
              </Pastille>
            ) : (
              <Pastille genre="alerte" icone="alerte">
                Total après : {da(total)}, au-dessus de {da(bc.budget)}
              </Pastille>
            )}
            {sousConsomme ? (
              <Pastille genre="alerte" icone="alerte">
                Un budget passe sous le consommé
              </Pastille>
            ) : (
              <Pastille genre="ok" icone="coche">
                Aucun budget sous le consommé
              </Pastille>
            )}
            {avecJustificatif &&
              (justificatif.trim() ? (
                <Pastille genre="ok" icone="coche">
                  Justificatif rempli
                </Pastille>
              ) : (
                <Pastille genre="alerte" icone="alerte">
                  Justificatif à écrire
                </Pastille>
              ))}
          </div>
        </div>
        <div className="rangee">
          <Champ id="message" label="Message, facultatif" maxLength={600} />
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Rien ne change avant la réponse. Une pause ou un arrêt se demande ici aussi, avec un justificatif : c’est votre agence qui décide.</span>
        </p>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Les dates d’une campagne lancée ne changent pas. Pour d’autres dates, demandez l’arrêt de la campagne, puis ajoutez-en une nouvelle.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || aEnvoyer.length === 0}>
            <Icone nom="envoi" />
            Envoyer la demande
          </button>
        </div>
      </form>
    </>
  )
}
