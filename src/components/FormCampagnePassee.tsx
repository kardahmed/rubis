'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { ajouterCampagnePassee } from '@/app/(app)/ads/actions'
import { calculPassee, nomCampagne, nomCout, trouverObjectif } from '@/lib/ads'
import { lireCentimes, lireMontant, usd } from '@/lib/format'
import type { ComptePub } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { ChoixObjectif } from './ChoixObjectif'
import { ChoixZones } from './ChoixZones'
import { Champ, Icone, Message, classeBouton } from './ui'

type Props = {
  // Le budget : son nom (« FAC 2026-006, SARL BENZAMIA PROMOTION »), le début du nom des campagnes (« Client_FAC 2026-006 »),
  // ce qui reste à répartir, et où revenir.
  budget: { id: string; nom: string; prefixe: string; reste: number; retour: string }
  // Mes comptes pub ouverts, hors Meta.
  comptes: ComptePub[]
  // Numéro d'ordre que prendra la campagne.
  ordre: number
  aujourdhui: string
}

// « en dollars », « en roupies », « en euros » : la devise d'un compte pub, dite dans la liste.
const enDevise = (d: string) => {
  const n = d.trim().toLowerCase()
  return n === 'dollar' ? 'en dollars' : n === 'roupie' ? 'en roupies' : n === 'euro' ? 'en euros' : `en ${d}`
}
const symbole = (d: string) => (d.trim().toLowerCase() === 'dollar' ? '$' : d)

// Ajouter une campagne déjà terminée (maquette validée le 17/12/2026) : elle a tourné sans passer par Rubis, sur une
// plateforme qu'il ne lit pas. Elle entre « Terminée » avec ses vraies dates et ses vrais chiffres.
function Formulaire({ budget, comptes, ordre, aujourdhui }: Props) {
  const [etat, action, enCours] = useActionState(ajouterCampagnePassee, {})
  const v = etat.valeurs ?? {}
  const [compteId, setCompteId] = useState(v.compte_id ?? (comptes.length === 1 ? comptes[0].id : ''))
  const [objectif, setObjectif] = useState(v.objectif ?? '')
  const [debut, setDebut] = useState(v.debut ?? '')
  const [depense, setDepense] = useState(v.depense ?? '')
  const [resultat, setResultat] = useState(v.resultat ?? '')

  const compte = comptes.find((c) => c.id === compteId)
  const o = trouverObjectif(objectif)
  const calcul = calculPassee(lireCentimes(depense), compte?.taux_dollar, lireMontant(resultat), Boolean(o?.cpm))
  const apres = Math.round((budget.reste - calcul.depenseUsd) * 100) / 100
  // Jamais plus que ce qui reste sur le budget : dit tout de suite, et l'enregistrement est bloqué.
  const depasse = calcul.depenseUsd > Math.max(budget.reste, 0) + 0.004
  const enCause = (n: string) => (n === 'depense' && depasse) || etat.champ === n || undefined

  return (
    <>
      <div>
        <h1>Ajouter une campagne déjà terminée</h1>
        <p className="sous">
          {budget.nom}. Il reste {usd(Math.max(budget.reste, 0))} à répartir.
        </p>
      </div>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Pour une campagne qui a tourné sans passer par Rubis, sur une plateforme qu’il ne lit pas : TikTok, Snapchat, Google… Une campagne Meta se range depuis Media buying.</span>
      </p>
      <form action={action}>
        <input type="hidden" name="budget_id" value={budget.id} />
        <div className="rangee">
          <div className="champ">
            <label htmlFor="compte_id">Compte pub</label>
            <select id="compte_id" name="compte_id" className="choix" value={compteId} onChange={(e) => setCompteId(e.target.value)} required aria-invalid={enCause('compte_id')}>
              <option value="">{comptes.length ? 'Choisir un compte' : 'Aucun compte hors Meta'}</option>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}, {c.plateforme}, {enDevise(c.devise)}
                </option>
              ))}
            </select>
          </div>
        </div>
        {comptes.length === 0 && <Message genre="erreur">Tu n’as pas de compte pub hors Meta. Ajoute-le dans Mes informations, « Comptes pub et coûts ».</Message>}
        <div className="rangee">
          <Champ id="nom_plateforme" label="Son nom sur la plateforme" maxLength={300} defaultValue={v.nom_plateforme ?? ''} autoComplete="off" />
        </div>
        <ChoixObjectif enLigne prefixe="passee_" objectif={objectif} lieu={v.lieu ?? ''} onChange={(x) => setObjectif(x)} />
        <ChoixZones defaultValue={v.zone ?? ''} />
        <div className="rangee">
          <Champ id="debut" label="Du" type="date" max={aujourdhui} value={debut} onChange={(e) => setDebut(e.target.value)} required aria-invalid={enCause('debut')} />
          <Champ id="fin" label="Au" type="date" min={debut || undefined} max={aujourdhui} defaultValue={v.fin ?? ''} required aria-invalid={enCause('fin')} />
        </div>
        <div className="rangee">
          <Champ id="depense" montant label="Dépensé" droite unite={compte ? symbole(compte.devise) : '$'} inputMode="decimal" value={depense} onChange={(e) => setDepense(e.target.value)} required aria-invalid={enCause('depense')} />
          <Champ id="resultat" label="Résultat" droite unite={o?.resultats ?? 'résultats'} inputMode="numeric" maxLength={16} value={resultat} onChange={(e) => setResultat(e.target.value)} required aria-invalid={enCause('resultat')} />
        </div>
        {depasse && (
          <p className="erreur-champ">
            Il reste {usd(Math.max(budget.reste, 0))} à répartir sur ce budget, et elle a dépensé {usd(calcul.depenseUsd)}.
          </p>
        )}

        <div className="trait" />
        {compte && symbole(compte.devise) !== '$' && calcul.depenseUsd > 0 && (
          <div className="cle-valeur">
            <span>Dépensé, en dollars</span>
            <span>{usd(calcul.depenseUsd)}</span>
          </div>
        )}
        <div className="cle-valeur">
          <span>Coût réel</span>
          <span>{calcul.reel !== null && o ? nomCout(calcul.reel, o) : '—'}</span>
        </div>
        <div className="cle-valeur">
          <span>Reste à répartir, une fois ajoutée</span>
          <span>{calcul.depenseUsd > 0 ? usd(apres) : '—'}</span>
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Elle arrive « Terminée », avec ces dates et ces chiffres. Son budget est ce qu’elle a dépensé.</span>
        </p>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Son objectif vaut son résultat, comme pour une campagne Meta rangée après coup.</span>
        </p>
        {compte && o && debut && (
          <p className="petit" style={{ overflowWrap: 'anywhere' }}>
            Nom dans Rubis, composé tout seul : {nomCampagne(budget.prefixe, debut, compte.plateforme, o.nom, ordre)}
          </p>
        )}

        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={budget.retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || depasse || comptes.length === 0}>
            <Icone nom="coche" />
            Ajouter la campagne
          </button>
        </div>
      </form>
    </>
  )
}

export function FormCampagnePassee(props: Props) {
  return (
    <ANeuf>
      <Formulaire {...props} />
    </ANeuf>
  )
}
