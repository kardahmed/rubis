'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { arreterEtRelancer } from '@/app/(app)/ads/actions'
import { ecrirePrix, nomCampagne, nomCout, objectifCalcule, trouverObjectif } from '@/lib/ads'
import { dateFr } from '@/lib/calculs'
import { lireCentimes, nombre, saisieCentimes, usd } from '@/lib/format'
import type { Campagne, ComptePub, CoutPeriode } from '@/lib/types'
import { Champ, Icone, Message, classeBouton } from './ui'

type Props = {
  campagne: Campagne
  sous: string
  retour: string
  // Ce qu'elle a dépensé et son résultat, d'après le dernier import.
  depense: number
  resultat: number
  // Le budget : son nom, et le numéro d'ordre de la nouvelle campagne.
  budget: { nom: string; ordre: number }
  jour: string
  comptes: ComptePub[]
  couts: CoutPeriode[]
}

const Ligne = ({ label, valeur }: { label: string; valeur: string }) => (
  <div className="ligne entre">
    <span>{label}</span>
    <span className="fort" style={{ textAlign: 'right', overflowWrap: 'anywhere' }}>
      {valeur}
    </span>
  </div>
)

export function FormRelancer({ campagne, sous, retour, depense, resultat, budget, jour, comptes, couts }: Props) {
  const [etat, action, enCours] = useActionState(arreterEtRelancer, {})
  const o = trouverObjectif(campagne.objectif)
  const abo = campagne.mode === 'abo'
  const reste = Math.round((campagne.budget_usd - depense) * 100) / 100
  const [compteId, setCompteId] = useState(campagne.compte_id)
  const [montant, setMontant] = useState(saisieCentimes(Math.max(reste, 0)))
  const proposes = comptes.filter((c) => c.plateforme === campagne.plateforme && !c.ferme_le)
  // Au prix client, la nouvelle garde le prix de l'ancienne : son coût en dollars en est tiré, quel que soit le compte.
  const prix = Number(campagne.prix_client) > 0 ? Number(campagne.prix_client) : null
  const cout = prix ? campagne.cout : (couts.find((x) => x.compte_id === compteId && x.objectif === campagne.objectif)?.cout ?? (compteId === campagne.compte_id ? campagne.cout : undefined))
  const nouveau = abo ? Math.max(reste, 0) : lireCentimes(montant)
  const avant = objectifCalcule(depense, campagne.cout, campagne.cpm)
  const apres = cout ? objectifCalcule(nouveau, cout, campagne.cpm) : null
  const unite = o?.resultats ?? 'résultats'
  return (
    <>
      <div>
        <h1>Arrêter et relancer</h1>
        <p className="sous">{sous}</p>
      </div>
      <form action={action}>
        <input type="hidden" name="id" value={campagne.id} />
        <h2>La campagne arrêtée</h2>
        <p className="petit">
          Avant : {campagne.debut && campagne.fin ? `du ${dateFr(campagne.debut)} au ${dateFr(campagne.fin)}, ` : ''}budget pub {usd(campagne.budget_usd)}, objectif calculé{' '}
          {nombre(campagne.objectif_calcule)} {unite}.
        </p>
        <Ligne label="Nom" valeur={campagne.nom} />
        <Ligne label="Dates" valeur={campagne.debut ? `du ${dateFr(campagne.debut)} au ${dateFr(jour)}` : `jusqu’au ${dateFr(jour)}`} />
        <Ligne label="Budget pub" valeur={`${usd(depense)}, ce qu’elle a dépensé`} />
        <Ligne label="Objectif calculé" valeur={`${nombre(avant)} ${unite}`} />
        <Ligne label="Résultat" valeur={`${nombre(resultat)} ${unite}`} />

        <div className="trait" />
        <h2>La nouvelle campagne</h2>
        <Ligne label="Nom" valeur={nomCampagne(budget.nom, jour, campagne.plateforme, campagne.objectif, budget.ordre)} />
        <div className="rangee">
          <Champ id="debut" label="Date de début" type="date" defaultValue={etat.valeurs?.debut ?? ''} required />
          <Champ id="fin" label="Date de fin" type="date" defaultValue={etat.valeurs?.fin ?? ''} required />
        </div>
        <div className="rangee">
          <div className="champ">
            <label htmlFor="compte_id">Compte pub</label>
            <select id="compte_id" name="compte_id" className="choix" value={compteId} onChange={(e) => setCompteId(e.target.value)} required>
              {proposes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}, {c.devise.toLowerCase()}
                </option>
              ))}
            </select>
          </div>
          {!abo && <Champ id="budget_usd" montant label="Budget pub" droite unite="$" inputMode="decimal" maxLength={12} value={montant} onChange={(e) => setMontant(e.target.value)} required />}
        </div>
        {prix ? (
          <Ligne label="Prix client" valeur={`${ecrirePrix(prix)}\u00a0DA ${o?.cpm ? 'les 1\u00a0000 impressions' : `par ${o?.par || 'résultat'}`}`} />
        ) : (
          <Ligne label="Coût de la période" valeur={cout ? nomCout(cout, o) : 'À régler pour ce compte'} />
        )}
        <div className="encart">
          <span className="fort">Objectif calculé</span>
          <span className="montant">{apres !== null ? `${nombre(apres)} ${unite}` : '—'}</span>
        </div>
        <p className="remarque" style={{ fontWeight: 600, color: nouveau > 0 && nouveau <= reste ? 'var(--vert)' : 'var(--sombre)' }}>
          <Icone nom={nouveau > 0 && nouveau <= reste ? 'coche' : 'alerte'} taille={16} />
          <span>
            Budget : {usd(nouveau)} sur {usd(Math.max(reste, 0))} restants.
            {apres !== null ? ` Objectifs : ${nombre(avant)} + ${nombre(apres)} = ${nombre(avant + apres)}.` : ''}
          </span>
        </p>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>
            La campagne arrêtée garde son résultat. La nouvelle reprend ses ad sets et ses ads, et part « À lancer » : c’est toi qui la lances.
            {abo ? ' En ABO, chaque ad set reprend ce qui lui reste.' : ''}
          </span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || reste <= 0}>
            <Icone nom="coche" />
            Arrêter et créer la nouvelle campagne
          </button>
        </div>
      </form>
    </>
  )
}
