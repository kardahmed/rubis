'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerCampagne, supprimerCampagne } from '@/app/(app)/ads/actions'
import { OBJECTIFS, PLATEFORMES, ZONES, champsDemande, jourDemande, nomCampagne, nomCout, objectifCalcule, trouverObjectif } from '@/lib/ads'
import { lireCentimes, nombre, saisieCentimes, usd } from '@/lib/format'
import type { Campagne, ComptePub, CoutPeriode, Demande } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'

type Props = {
  // Le budget de la campagne : son nom (« BC 2026-003 »), la date qui entre dans le nom de la campagne (le jour où elle est ajoutée),
  // et ce qui reste à répartir (sans cette campagne).
  budget: { id: string; nom: string; date: string; reste: number; retour: string }
  comptes: ComptePub[]
  couts: CoutPeriode[]
  campagne?: Campagne
  // La demande du client d'où vient la campagne : elle préremplit la fenêtre, et quitte « À valider » à l'enregistrement.
  demande?: Demande
  // Numéro d'ordre que prendra une nouvelle campagne.
  ordre: number
}

function Formulaire({ budget, comptes, couts, campagne, demande, ordre }: Props) {
  const voulu = demande ? champsDemande(demande.texte) : {}
  const [etat, action, enCours] = useActionState(enregistrerCampagne, {})
  const lancee = Boolean(campagne && campagne.etat !== 'alancer')
  const terminee = campagne?.etat === 'terminee'
  const [plateforme, setPlateforme] = useState<string>(campagne?.plateforme ?? PLATEFORMES.find((p) => p === voulu['Plateforme']) ?? PLATEFORMES[0])
  const [objectif, setObjectif] = useState(campagne?.objectif ?? OBJECTIFS.find((x) => x.nom === voulu['Objectif'])?.nom ?? OBJECTIFS[0].nom)
  const [compteId, setCompteId] = useState(campagne?.compte_id ?? '')
  const [mode, setMode] = useState<string>(campagne?.mode ?? 'cbo')
  const [montant, setMontant] = useState(campagne && campagne.mode === 'cbo' ? saisieCentimes(campagne.budget_usd) : '')

  // Les comptes de la plateforme choisie (ouverts, ou celui que la campagne a déjà).
  const proposes = comptes.filter((c) => c.plateforme === plateforme && (!c.ferme_le || c.id === campagne?.compte_id))
  const compte = proposes.find((c) => c.id === compteId) ?? (proposes.length === 1 ? proposes[0] : undefined)
  const o = trouverObjectif(objectif)
  const coutRegle = (id: string) => couts.find((x) => x.compte_id === id && x.objectif === objectif)?.cout
  // Une campagne lancée garde le coût qu'elle avait à son lancement.
  const cout = lancee && campagne ? campagne.cout : compte ? (coutRegle(compte.id) ?? (campagne && campagne.compte_id === compte.id && campagne.objectif === objectif ? campagne.cout : undefined)) : undefined
  const budgetUsd = mode === 'cbo' ? lireCentimes(montant) : (campagne?.adsets ?? []).reduce((s, a) => s + (a.budget_usd ?? 0), 0)
  const prevu = cout && o ? objectifCalcule(budgetUsd, cout, o.cpm) : null
  const nom = lancee && campagne ? campagne.nom : nomCampagne(budget.nom, budget.date, plateforme, objectif, campagne?.ordre ?? ordre)

  return (
    <>
      <div>
        <h1>{campagne ? 'Modifier la campagne' : 'Ajouter une campagne'}</h1>
        <p className="sous">
          {budget.nom}. Il reste {usd(Math.max(budget.reste, 0))} à répartir.
        </p>
      </div>
      {demande && (
        <div className="bloc" style={{ padding: 16 }}>
          <p className="fort">La demande du client</p>
          <p className="sous" style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere', marginTop: 6 }}>
            {demande.texte}
          </p>
        </div>
      )}
      <form action={action}>
        {demande && <input type="hidden" name="demande_id" value={demande.id} />}
        {campagne ? <input type="hidden" name="id" value={campagne.id} /> : <input type="hidden" name="budget_id" value={budget.id} />}
        <div className="rangee">
          <div className="champ">
            <label htmlFor="plateforme">Plateforme</label>
            <select id="plateforme" name="plateforme" className="choix" value={plateforme} onChange={(e) => setPlateforme(e.target.value)} disabled={lancee}>
              {PLATEFORMES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </div>
          <div className="champ">
            <label htmlFor="objectif">Objectif</label>
            <select id="objectif" name="objectif" className="choix" value={objectif} onChange={(e) => setObjectif(e.target.value)} disabled={lancee}>
              {OBJECTIFS.map((x) => (
                <option key={x.nom}>{x.nom}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="rangee">
          <Champ id="zone" label="Zone" maxLength={160} list="zones" autoComplete="off" placeholder="Alger, Blida" defaultValue={etat.valeurs?.zone ?? campagne?.zone ?? voulu['Zone'] ?? ''} />
          <datalist id="zones">
            {ZONES.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
        </div>
        <div className="rangee">
          <div className="champ">
            <label htmlFor="compte_id">Compte pub</label>
            <select id="compte_id" name="compte_id" className="choix" value={compte?.id ?? ''} onChange={(e) => setCompteId(e.target.value)} required disabled={lancee}>
              <option value="">{proposes.length ? 'Choisir un compte' : `Aucun compte ${plateforme}`}</option>
              {proposes.map((c) => {
                const regle = coutRegle(c.id)
                return (
                  <option key={c.id} value={c.id}>
                    {c.nom}, {c.devise.toLowerCase()}
                    {regle ? ` : ${nomCout(regle, o)}` : ' : coût à régler'}
                  </option>
                )
              })}
            </select>
          </div>
        </div>
        {proposes.length === 0 && (
          <Message genre="erreur">
            Tu n’as pas de compte {plateforme}. Ajoute-le dans Mes informations, « Comptes pub et coûts », avec son coût de la période.
          </Message>
        )}
        <Segment
          nom="mode"
          label="Mode de budget"
          options={[
            ['cbo', 'CBO : budget sur la campagne'],
            ['abo', 'ABO : budget par ad set'],
          ]}
          valeur={mode}
          surChoix={setMode}
        />
        {mode === 'cbo' ? (
          <div className="rangee">
            <Champ id="budget_usd" label="Budget pub" taille="moyen" droite unite="$" inputMode="decimal" maxLength={12} value={montant} onChange={(e) => setMontant(e.target.value)} required />
          </div>
        ) : (
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>En ABO, le budget se saisit sur chaque ad set : la campagne fait le total.</span>
          </p>
        )}
        <div className="rangee">
          <Champ id="debut" label="Date de début" type="date" defaultValue={etat.valeurs?.debut ?? campagne?.debut ?? jourDemande(voulu['Début souhaité'])} disabled={lancee} />
          <Champ id="fin" label="Date de fin" type="date" defaultValue={etat.valeurs?.fin ?? campagne?.fin ?? ''} disabled={lancee} />
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>
            {terminee
              ? 'Cette campagne est terminée : elle ne se modifie plus.'
              : lancee
              ? 'La campagne est lancée : sa plateforme, son objectif, ses dates et son compte ne changent plus. Pour les changer, c’est « Arrêter et relancer ».'
              : 'La date de fin est une date prévue : la campagne ne s’arrête pas toute seule, c’est toi qui l’arrêtes.'}
          </span>
        </p>

        <div className="trait" />
        <div className="ligne entre">
          <span>Coût de la période</span>
          <span className="fort">{cout ? nomCout(cout, o) : compte ? 'À régler pour ce compte et cet objectif' : '—'}</span>
        </div>
        <div className="encart">
          <span className="fort">Objectif calculé</span>
          <span className="montant">{prevu !== null && budgetUsd > 0 ? `${nombre(prevu)} ${o?.resultats ?? ''}` : '—'}</span>
        </div>
        <p className="petit" style={{ overflowWrap: 'anywhere' }}>
          Nom de la campagne, composé tout seul : {nom}
        </p>

        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={budget.retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || terminee}>
            <Icone nom="coche" />
            {campagne ? 'Enregistrer la campagne' : 'Ajouter la campagne'}
          </button>
        </div>
      </form>
      {campagne && !lancee && (
        <form action={supprimerCampagne}>
          <input type="hidden" name="id" value={campagne.id} />
          <button type="submit" className="lien-action">
            <Icone nom="croix" taille={16} />
            Supprimer cette campagne
          </button>
        </form>
      )}
    </>
  )
}

export function FormCampagne(props: Props) {
  if (props.campagne) return <Formulaire {...props} />
  return (
    <ANeuf>
      <Formulaire {...props} />
    </ANeuf>
  )
}
