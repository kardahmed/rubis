'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { augmenterBudget } from '@/app/(app)/ads/actions'
import { calculerBudget, type Leviers } from '@/lib/budgets'
import { da, lireMontant, taux, usd } from '@/lib/format'
import { Champ, Icone, Message, classeBouton } from './ui'

const Ligne = ({ label, valeur }: { label: string; valeur: string }) => (
  <div className="ligne entre">
    <span>{label}</span>
    <span className="fort">{valeur}</span>
  </div>
)

// Fenêtre « Augmenter le budget » d'un bon de commande : le budget monte, il ne baisse jamais.
// Ses leviers (commission, part dépensée en pub, taux) restent ceux du bon de commande.
export function FormAugmenter({ id, leviers, sous, retour }: { id: string; leviers: Leviers; sous: string; retour: string }) {
  const [etat, action, enCours] = useActionState(augmenterBudget, {})
  const [saisi, setSaisi] = useState(etat.valeurs?.nouveau ?? '')
  const nouveau = lireMontant(saisi)
  const avant = calculerBudget(leviers)
  const apres = nouveau > leviers.budget ? calculerBudget({ ...leviers, budget: nouveau }) : null
  return (
    <>
      <div>
        <h1>Augmenter le budget</h1>
        <p className="sous">{sous}</p>
      </div>
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <Ligne label="Budget actuel" valeur={da(leviers.budget)} />
        <div className="rangee">
          <Champ id="nouveau" montant label="Nouveau budget" taille="moyen" droite unite="DA" inputMode="numeric" maxLength={14} value={saisi} onChange={(e) => setSaisi(e.target.value)} required />
        </div>
        <div className="trait" />
        <Ligne label={`Commission ${taux(leviers.commission_pct)}\u00A0%`} valeur={apres ? da(apres.commission) : '—'} />
        <Ligne label="Total client" valeur={apres ? da(apres.total) : '—'} />
        <div className="encart">
          <span className="fort">Vrai budget pub</span>
          <span className="montant">{apres ? usd(apres.dollars) : '—'}</span>
        </div>
        {apres && <p className="petit">{usd(Math.round((apres.dollars - avant.dollars) * 100) / 100)} de plus à répartir sur les campagnes.</p>}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Le budget d’un bon de commande ne baisse jamais. Sa commission, sa part dépensée en pub et son taux ne changent pas.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Augmenter le budget
          </button>
        </div>
      </form>
    </>
  )
}
