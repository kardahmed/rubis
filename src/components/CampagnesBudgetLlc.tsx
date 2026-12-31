'use client'

// Les campagnes d'un client de la LLC à rattacher à un de ses budgets (31/12/2026) : cochées, elles comptent dans sa dépense.
import Link from 'next/link'
import { useActionState, useState } from 'react'
import { lierCampagnesBudgetLlc } from '@/app/(app)/llc/budgets/actions'
import { Icone, Message, classeBouton } from './ui'

type Choix = { id: string; nom: string; depense: string; ailleurs: string; coche: boolean }

export function CampagnesBudgetLlc({ budgetId, nom, clientId, choix }: { budgetId: string; nom: string; clientId: string; choix: Choix[] }) {
  const [etat, action, enCours] = useActionState(lierCampagnesBudgetLlc, {})
  const [cochees, setCochees] = useState(() => new Set(choix.filter((c) => c.coche).map((c) => c.id)))
  const basculer = (id: string) =>
    setCochees((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  return (
    <>
      <div>
        <h1>Campagnes du budget</h1>
        <p className="sous">{nom}</p>
      </div>
      <form action={action} className="pile">
        <input type="hidden" name="budget_id" value={budgetId} />
        {[...cochees].map((id) => (
          <input key={id} type="hidden" name="ids" value={id} />
        ))}
        {choix.length === 0 ? (
          <p className="sous">Aucune campagne attribuée à ce client.</p>
        ) : (
          <div className="tableau serre bloc pj-defile">
            <table style={{ minWidth: 520 }}>
              <thead>
                <tr>
                  <th scope="col" aria-label="Choisir" style={{ width: 44 }} />
                  <th scope="col">Campagne</th>
                  <th scope="col" className="num">
                    Dépense
                  </th>
                </tr>
              </thead>
              <tbody>
                {choix.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <input type="checkbox" checked={cochees.has(c.id)} onChange={() => basculer(c.id)} aria-label={`Rattacher ${c.nom}`} />
                    </td>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">{c.nom}</span>
                        {c.ailleurs && !cochees.has(c.id) && <span className="petit">Dans {c.ailleurs}</span>}
                      </div>
                    </td>
                    <td className="num">{c.depense}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={`/llc/clients/${clientId}?onglet=budgets`} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || choix.length === 0}>
            <Icone nom="coche" />
            Enregistrer
          </button>
        </div>
      </form>
    </>
  )
}
