'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { relancerTerminee } from '@/app/(app)/ads/actions'
import { Champ, Icone, Message, classeBouton } from './ui'

// Relancer une campagne terminée depuis Media planning : même bon de commande, ad sets et ads repris, budget pris dans le reste.
// « marge » : ce que la répartition peut prendre en plus du budget (jusqu'à 100 DA, en dollars).
export function FormRelancerTerminee({ id, ancienne, nouvelle, resume, reste, marge = 0, adsets, aujourdhui }: { id: string; ancienne: string; nouvelle: string; resume: string; reste: number; marge?: number; adsets: string[]; aujourdhui: string }) {
  const [etat, action, enCours] = useActionState(relancerTerminee, {})
  const [budget, setBudget] = useState(etat.valeurs?.budget_usd ?? String(reste).replace('.', ','))
  const n = Number(budget.replace(/\s/g, '').replace(',', '.'))
  const depasse = Number.isFinite(n) && n > reste + marge + 0.001
  const fmt = (x: number) => `${x.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`
  return (
    <>
      <div>
        <h1>Relancer la campagne</h1>
        <p className="sous">Une nouvelle campagne, liée au même bon de commande.</p>
      </div>
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <div className="bloc pile" style={{ gap: 6, padding: 14, background: 'var(--surface-2)' }}>
          <div className="ligne entre" style={{ gap: 12 }}>
            <span className="sous">Terminée</span>
            <span className="fort" style={{ overflowWrap: 'anywhere', textAlign: 'right' }}>{ancienne}</span>
          </div>
          <span className="petit" style={{ textAlign: 'right' }}>{resume}</span>
          <div className="ligne entre" style={{ gap: 12 }}>
            <span className="sous">Nouvelle</span>
            <span className="fort" style={{ overflowWrap: 'anywhere', textAlign: 'right' }}>{nouvelle}</span>
          </div>
        </div>
        <div className="rangee">
          <Champ id="budget_usd" label="Budget ($)" taille="court" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} required aria-invalid={depasse || etat.champ === 'budget_usd' || undefined} />
          <Champ id="debut" label="Début" type="date" defaultValue={etat.valeurs?.debut ?? aujourdhui} required aria-invalid={etat.champ === 'debut' || undefined} />
        </div>
        {depasse ? <p className="erreur-champ">Il reste {fmt(reste)} à répartir sur ce bon de commande.</p> : <p className="petit">Reste à répartir : {fmt(reste)} · sans date de fin</p>}
        <div className="pile" style={{ gap: 6 }}>
          <span className="petit fort">Reprend de la campagne terminée</span>
          {adsets.map((a) => (
            <span key={a} className="ligne" style={{ gap: 8 }}>
              <Icone nom="coche" taille={16} />
              {a}
            </span>
          ))}
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Ensuite, le même parcours : tu la vérifies dans Media planning, tu crées le brouillon sur Meta, puis tu la publies dans Media buying.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href="/media-planning" className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || depasse}>
            <Icone nom="plus" />
            Créer la campagne
          </button>
        </div>
      </form>
    </>
  )
}
