import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { classeBouton } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { lireAdsClientAgence, lireMonEspace, lirePlanBC, lirePlansAgence, nomBudgetClient } from '@/lib/espace-client'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Dupliquer ce plan' }

// L'agence duplique un plan accepté sur un autre bon de commande ouvert de ce client, qui n'a pas encore de plan.
// Le nouveau plan s'ouvre en brouillon, sans les dates : rien n'est gardé avant « Enregistrer le brouillon ».
export default async function DupliquerPlan({ params }: { params: Promise<{ id: string; budget: string }> }) {
  const { id, budget } = await params
  const [espace, ctx, ads, plans] = await Promise.all([lireMonEspace(), lirePlanBC(budget), lireAdsClientAgence(id), lirePlansAgence()])
  if (!espace || espace.client.type !== 'agence' || !ctx || ctx.client.id !== id || !ctx.plan) notFound()
  const pris = new Set(plans.filter((p) => p.etat === 'envoye' || p.etat === 'accepte').map((p) => p.budget_id))
  const libres = ads.budgets.filter((b) => b.id !== budget && b.etat === 'ouvert' && !pris.has(b.id) && !ads.campagnes.some((c) => c.budget_id === b.id))
  const retour = `/espace/clients/${id}/plan/${budget}`
  return (
    <>
      <div>
        <h1>Dupliquer ce plan</h1>
        <p className="sous">Choisissez le bon de commande du nouveau plan. Il s’ouvre en brouillon, sans les dates.</p>
      </div>
      {libres.length === 0 ? (
        <p className="sous">Aucun autre bon de commande ouvert sans plan pour {ctx.client.nom}. Créez d’abord un bon de commande.</p>
      ) : (
        <ul className="pile" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 8 }}>
          {libres.map((b) => (
            <li key={b.id} className="ligne entre bloc" style={{ padding: '12px 14px', flexWrap: 'nowrap' }}>
              <div className="deux-lignes" style={{ minWidth: 0 }}>
                <span className="fort">{nomBudgetClient(b)}</span>
                <span className="petit">
                  Budget de {da(b.budget)}, du {dateFr(b.date)}.
                </span>
              </div>
              <Link href={`/espace/clients/${id}/plan/${b.id}?depuis=${ctx.plan!.id}`} className={classeBouton()} style={{ whiteSpace: 'nowrap' }}>
                Dupliquer ici
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="actions">
        <Link href={retour} className={classeBouton()}>
          Annuler
        </Link>
      </div>
    </>
  )
}
